import { randomUUID } from 'node:crypto';
import { expect } from '@jest/globals';
import { UnauthorizedError } from '../../../src/common/domain/domain-error.js';
import type { BestAttemptRecord } from '../../../src/modules/progress/application/transaction-runner.js';
import type { GameId, GameProgress } from '../../../src/modules/progress/domain/progress.js';
import { PrismaTransactionRunner } from '../../../src/modules/progress/infrastructure/prisma-transaction-runner.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { ProgressMother } from '../mothers/progress.mother.js';
import { UserMother } from '../mothers/user.mother.js';
import { IntegrationDatabase, storeUser } from './integration-database.js';

/** The public name of the player whose work runs unless a test names another one. */
const ANA = 'AnaP';

/**
 * The units of work of a sync in PostgreSQL, run by `PrismaTransactionRunner`, as a test sees it (ARQ-04-API §3,
 * D-231, ESTRATEGIA-PRUEBAS §5.1).
 *
 * `start()` empties the database and registers AnaP, whose work runs unless a test names another player; `given…`
 * runs earlier units of work or registers players, and returns this API so the calls chain; a single `when…`
 * runs one unit of work, or several at once; `then…` checks what it answered and what is stored. It hides the
 * connection and the construction of the runner.
 */
export class ProgressTransactionsTestApi {
  private readonly runner: PrismaTransactionRunner;
  private readonly arrangements: (() => Promise<void>)[] = [];
  private readonly userIds = new Map<string, string>();
  private locked: GameProgress | undefined;
  private results: PromiseSettledResult<unknown>[] = [];
  private error: unknown;

  private constructor(private readonly prisma: PrismaService) {
    this.runner = new PrismaTransactionRunner(prisma);
  }

  /** A new API over an empty database where AnaP is registered. */
  static async start(): Promise<ProgressTransactionsTestApi> {
    const api = new ProgressTransactionsTestApi(await IntegrationDatabase.empty());
    await api.userIdOf(ANA);
    return api;
  }

  static close(): Promise<void> {
    return IntegrationDatabase.close();
  }

  /** Another registered player, known by the public name. */
  givenThePlayer(name: string): this {
    this.arrangements.push(async () => {
      await this.userIdOf(name);
    });
    return this;
  }

  /** An earlier unit of work of AnaP locked the row and saved this progress. */
  givenTheSavedProgress(progress: GameProgress): this {
    this.arrangements.push(() => this.saveProgress(progress));
    return this;
  }

  /** An earlier unit of work of AnaP saved these best attempts. */
  givenTheSavedBestAttempts(...attempts: readonly BestAttemptRecord[]): this {
    this.arrangements.push(() => this.saveBestAttempts(ANA, attempts));
    return this;
  }

  /** A unit of work of AnaP that only locks the row of the variant and keeps what it answers. */
  async whenTheProgressIsLocked(gameId: GameId): Promise<void> {
    await this.arrange();
    this.locked = await this.runner.run((unit) => unit.lockProgress(this.idOf(ANA), gameId));
  }

  /** A unit of work of AnaP that locks the row of the variant and saves this progress. */
  async whenTheProgressIsSaved(progress: GameProgress): Promise<void> {
    await this.arrange();
    await this.saveProgress(progress);
  }

  /** A unit of work of AnaP that saves the progress and the best attempt, then fails. */
  async whenTheWorkFailsAfterSaving(
    progress: GameProgress,
    attempt: BestAttemptRecord,
    message: string,
  ): Promise<void> {
    await this.arrange();
    try {
      await this.runner.run(async (unit) => {
        await unit.lockProgress(this.idOf(ANA), progress.gameId);
        await unit.saveProgress(this.idOf(ANA), progress);
        await unit.saveBestAttempts(this.idOf(ANA), [attempt]);
        throw new Error(message);
      });
    } catch (error) {
      this.error = error;
    }
  }

  /** A unit of work of AnaP that saves these best attempts. */
  async whenTheBestAttemptsAreSaved(...attempts: readonly BestAttemptRecord[]): Promise<void> {
    await this.whenTheBestAttemptsOfAreSaved(ANA, ...attempts);
  }

  /** A unit of work of the player that saves these best attempts. */
  async whenTheBestAttemptsOfAreSaved(
    name: string,
    ...attempts: readonly BestAttemptRecord[]
  ): Promise<void> {
    await this.arrange();
    await this.saveBestAttempts(name, attempts);
  }

  /**
   * A unit of work of a user whose account no longer exists (deleted while its token was valid): it locks the row of
   * the variant and saves this progress and these best attempts, or only the best attempts when `lock` is false.
   */
  async whenAUserThatNoLongerExistsSaves(
    progress: GameProgress,
    attempts: readonly BestAttemptRecord[],
    { lock = true }: { lock?: boolean } = {},
  ): Promise<void> {
    await this.arrange();
    const userId = randomUUID();
    try {
      await this.runner.run(async (unit) => {
        if (lock) {
          await unit.lockProgress(userId, progress.gameId);
          await unit.saveProgress(userId, progress);
        }
        await unit.saveBestAttempts(userId, attempts);
      });
    } catch (error) {
      this.error = error;
    }
  }

  /**
   * Syncs of AnaP that run at once, one per level: each locks the Hexa Fit row, reads the levels stored in `hex`
   * and saves them with its own level added.
   */
  async whenSyncsAddingOneLevelEachRunAtOnce(...levelIds: readonly string[]): Promise<void> {
    await this.arrange();
    const userId = this.idOf(ANA);
    await Promise.all(
      levelIds.map((levelId) =>
        this.runner.run(async (unit) => {
          const stored =
            (await unit.lockProgress(userId, 'hexa-fit')) ?? ProgressMother.fitWithLevels();
          const levels = (stored.sections['hex'] as { levels: object } | undefined)?.levels ?? {};
          await unit.saveProgress(
            userId,
            ProgressMother.fitWithLevels(...Object.keys(levels), levelId),
          );
        }),
      ),
    );
  }

  /** Two first units of work of AnaP lock the row of a variant that has no row yet, at the same time. */
  async whenTwoFirstSyncsLockAtOnce(gameId: GameId): Promise<void> {
    await this.arrange();
    this.results = await Promise.allSettled([
      this.runner.run((unit) => unit.lockProgress(this.idOf(ANA), gameId)),
      this.runner.run((unit) => unit.lockProgress(this.idOf(ANA), gameId)),
    ]);
  }

  thenTheLockAnsweredNothing(): void {
    expect(this.locked).toBeUndefined();
  }

  /** A new unit of work reads back this progress. */
  async thenTheStoredProgressIs(progress: GameProgress): Promise<void> {
    expect(await this.lockedNow(progress.gameId)).toEqual(progress);
  }

  /** A new unit of work reads back these levels in the `hex` section of Hexa Fit, in this order. */
  async thenTheStoredLevelsAre(...levelIds: readonly string[]): Promise<void> {
    expect(await this.storedLevels()).toEqual(levelIds);
  }

  /** A new unit of work reads back these levels in the `hex` section of Hexa Fit, in any order. */
  async thenTheStoredLevelsInAnyOrderAre(...levelIds: readonly string[]): Promise<void> {
    expect((await this.storedLevels()).sort()).toEqual(levelIds);
  }

  async thenTheNumberOfStoredProgressRowsIs(count: number): Promise<void> {
    expect(await this.prisma.progress.count()).toBe(count);
  }

  thenItFailedWith(message: string): void {
    expect(this.error).toBeInstanceOf(Error);
    expect((this.error as Error).message).toContain(message);
  }

  /** The work was refused like a token that is no longer valid (`401` with `invalid_token`), not as a database error. */
  thenItWasRefusedAsAnInvalidToken(): void {
    expect(this.error).toBeInstanceOf(UnauthorizedError);
    expect(this.error).toMatchObject({ invalidToken: true });
  }

  /** Neither the progress, nor the best attempts, nor the row the lock created stays. */
  async thenNothingIsStored(): Promise<void> {
    expect(await this.prisma.progress.count()).toBe(0);
    expect(await this.prisma.bestAttempt.count()).toBe(0);
  }

  /** The stored best attempts, ordered by level, as `[levelId, stars, score]`. */
  async thenTheStoredBestAttemptsAre(
    ...rows: readonly [string, number | null, number | null][]
  ): Promise<void> {
    const stored = await this.prisma.bestAttempt.findMany({ orderBy: { levelId: 'asc' } });
    expect(stored.map((row) => [row.levelId, row.stars, row.score])).toEqual(rows);
  }

  /** There is a single stored best attempt, and it has these values. */
  async thenTheOnlyStoredBestAttemptHas(values: Record<string, unknown>): Promise<void> {
    const rows = await this.prisma.bestAttempt.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject(values);
  }

  /** The first stored best attempt has these values and was achieved at this instant (ISO 8601). */
  async thenTheStoredBestAttemptHas(
    values: Record<string, unknown>,
    achievedAt: string,
  ): Promise<void> {
    const row = await this.prisma.bestAttempt.findFirstOrThrow();
    expect(row).toMatchObject(values);
    expect(row.achievedAt.toISOString()).toBe(achievedAt);
  }

  async thenTheNumberOfStoredBestAttemptsIs(count: number): Promise<void> {
    expect(await this.prisma.bestAttempt.count()).toBe(count);
  }

  thenBothEndedWell(): void {
    expect(this.results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled']);
  }

  private async saveProgress(progress: GameProgress): Promise<void> {
    await this.runner.run(async (unit) => {
      await unit.lockProgress(this.idOf(ANA), progress.gameId);
      await unit.saveProgress(this.idOf(ANA), progress);
    });
  }

  private async saveBestAttempts(
    name: string,
    attempts: readonly BestAttemptRecord[],
  ): Promise<void> {
    await this.runner.run((unit) => unit.saveBestAttempts(this.idOf(name), attempts));
  }

  private lockedNow(gameId: GameId): Promise<GameProgress | undefined> {
    return this.runner.run((unit) => unit.lockProgress(this.idOf(ANA), gameId));
  }

  private async storedLevels(): Promise<string[]> {
    const stored = await this.lockedNow('hexa-fit');
    return Object.keys((stored?.sections['hex'] as { levels: object }).levels);
  }

  private async arrange(): Promise<void> {
    for (const arrangement of this.arrangements.splice(0)) await arrangement();
  }

  private async userIdOf(name: string): Promise<string> {
    const userId =
      this.userIds.get(name) ?? (await storeUser(this.prisma, UserMother.player(name)));
    this.userIds.set(name, userId);
    return userId;
  }

  private idOf(name: string): string {
    const userId = this.userIds.get(name);
    if (userId === undefined) throw new Error(`${name} is not registered`);
    return userId;
  }
}
