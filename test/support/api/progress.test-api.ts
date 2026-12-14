import { expect } from '@jest/globals';
import type { FieldError } from '../../../src/common/domain/domain-error.js';
import type { CatalogEntry } from '../../../src/modules/levels/application/level-catalog.js';
import {
  GetProgressUseCase,
  type AllProgress,
} from '../../../src/modules/progress/application/get-progress.use-case.js';
import { SyncProgressUseCase } from '../../../src/modules/progress/application/sync-progress.use-case.js';
import type { BestAttemptRecord } from '../../../src/modules/progress/application/transaction-runner.js';
import { PlausibilityPolicy } from '../../../src/modules/progress/domain/plausibility-policy.js';
import { ProgressConsolidator } from '../../../src/modules/progress/domain/progress-consolidator.js';
import {
  DEFAULT_SCORE_CAPS,
  ProgressVariantRegistry,
  progressVariantStrategies,
} from '../../../src/modules/progress/domain/progress-variant-registry.js';
import type { IProgressVariantStrategy } from '../../../src/modules/progress/domain/progress-variant-strategy.js';
import type {
  GameId,
  GameProgress,
  LevelsSection,
} from '../../../src/modules/progress/domain/progress.js';
import { FakeClock } from '../fake-clock.js';
import { FIFTH_GAME_ID, FifthVariantStrategy } from '../fifth-variant-strategy.js';
import { InMemoryLevelCatalog } from '../fake-level-catalog.js';
import { InMemoryProgressRepository } from '../fake-progress-repository.js';
import { FakeProgressSchemaChecker } from '../fake-progress-schema-checker.js';
import { InMemoryTransactionRunner } from '../in-memory-transaction-runner.js';

/** A sync the test runs before its own, to prepare what is stored. */
interface EarlierSync {
  readonly userId: string;
  readonly progress: GameProgress;
}

/**
 * The progress of the users, read and synced through its use cases, as a test sees it (API-03, RN-COM-90,
 * D-231, ESTRATEGIA-PRUEBAS §5.1).
 *
 * `given…` stores progress, runs earlier syncs, publishes levels or makes the schema fail, and returns this API so
 * the calls chain; a single `when…` reads or syncs once; `then…` checks what is visible from outside: the answer,
 * the error, and the progress and best attempts that are stored. It hides the fakes and the construction of
 * `GetProgressUseCase` and `SyncProgressUseCase`.
 *
 * The clock says 2026-11-25T12:00:00Z, and the catalog publishes the levels of the examples of the contract:
 * `fit-hex-001` to `fit-hex-004` and `sort-hex-001` (hex), `fit-square-001` (square) and `sort-any-001` (any).
 * The variants are the four of the suite, with the default caps, unless `givenAFifthVariant` adds one.
 */
export class ProgressTestApi {
  private readonly stored = new Map<string, GameProgress[]>();
  private readonly transactions = new InMemoryTransactionRunner();
  private readonly catalog = new InMemoryLevelCatalog()
    .publish('fit-hex-001', 'hexa-fit', 'hex')
    .publish('fit-hex-002', 'hexa-fit', 'hex')
    .publish('fit-hex-003', 'hexa-fit', 'hex')
    .publish('fit-hex-004', 'hexa-fit', 'hex')
    .publish('fit-square-001', 'hexa-fit', 'square')
    .publish('sort-hex-001', 'hexa-sort', 'hex')
    .publish('sort-any-001', 'hexa-sort', 'any');
  private readonly earlierSyncs: EarlierSync[] = [];
  private readonly extraVariants: Partial<Record<GameId, IProgressVariantStrategy>> = {};
  private updateErrors: readonly FieldError[] = [];
  private shapeErrors: readonly FieldError[] = [];
  private schema = new FakeProgressSchemaChecker();
  private repository = new InMemoryProgressRepository();
  private earlierAnswer: GameProgress | undefined;
  private storedBefore = new Map<string, GameProgress>();
  private answer: unknown;
  private error: unknown;

  givenTheStoredProgressOf(userId: string, ...games: readonly GameProgress[]): this {
    this.stored.set(userId, [...(this.stored.get(userId) ?? []), ...games]);
    for (const game of games) {
      this.transactions.progress.set(`${userId}|${game.gameId}`, structuredClone(game));
    }
    return this;
  }

  /** A sync that already happened before the one of the `when…`. */
  givenTheUserAlreadySynced(userId: string, progress: GameProgress): this {
    this.earlierSyncs.push({ userId, progress });
    return this;
  }

  givenAPublishedLevel(
    levelId: string,
    gameId: CatalogEntry['gameId'],
    topology: CatalogEntry['topology'],
  ): this {
    this.catalog.publish(levelId, gameId, topology);
    return this;
  }

  /**
   * A fifth variant is registered with its own strategy (`FifthVariantStrategy`), and its level `fifth-any-001`
   * is published with topology `any` (api #93, D-261). Nothing else of `progress` changes.
   */
  givenAFifthVariant(): this {
    this.extraVariants[FIFTH_GAME_ID] = new FifthVariantStrategy();
    this.catalog.publish('fifth-any-001', FIFTH_GAME_ID as CatalogEntry['gameId'], 'any');
    return this;
  }

  /** The body does not fit `progressUpdate` (ARQ-04-API §3 step 1). */
  givenTheBodyBreaksTheUpdateSchema(...errors: readonly FieldError[]): this {
    this.updateErrors = errors;
    return this;
  }

  /** The sections do not have the shape of the variant of the route. */
  givenTheSectionsDoNotFitTheVariant(...errors: readonly FieldError[]): this {
    this.shapeErrors = errors;
    return this;
  }

  async whenTheUserAsksForTheirProgress(userId: string): Promise<void> {
    this.repository = new InMemoryProgressRepository(this.stored);
    await this.run(() => new GetProgressUseCase(this.repository).execute({ userId }));
  }

  /** The user sends the sections of `progress` to the route of its variant. */
  async whenTheUserSyncs(userId: string, progress: GameProgress): Promise<void> {
    await this.whenTheUserSendsTheBody(userId, progress.gameId, { sections: progress.sections });
  }

  /** The user sends `body`, as it is, to the route of `gameId`. */
  async whenTheUserSendsTheBody(userId: string, gameId: GameId, body: unknown): Promise<void> {
    const sync = this.syncProgress();
    for (const earlier of this.earlierSyncs) {
      this.earlierAnswer = await sync.execute({
        userId: earlier.userId,
        gameId: earlier.progress.gameId,
        body: { sections: earlier.progress.sections },
      });
    }
    this.storedBefore = structuredClone(this.transactions.progress);
    await this.run(() => sync.execute({ userId, gameId, body }));
  }

  thenTheAnswerIs(expected: GameProgress): void {
    expect(this.error).toBeUndefined();
    expect(this.answer).toEqual(expected);
  }

  thenTheGamesAre(...games: readonly GameProgress[]): void {
    expect((this.answer as AllProgress).games).toEqual(games);
  }

  thenTheUserGetsNoProgress(): void {
    expect(this.answer).toEqual({ games: [] });
  }

  thenOnlyTheProgressOfTheUserWasRead(userId: string): void {
    expect(this.repository.queriedFor).toEqual([userId]);
  }

  /** The answer of the sync has, in its `hex` section, only these levels. */
  thenTheAnswerHasOnlyTheLevels(...levelIds: readonly string[]): void {
    expect(Object.keys(this.answeredHex().levels)).toEqual(levelIds);
  }

  thenTheAnsweredStarsOf(levelId: string, stars: number): void {
    expect((this.answeredHex().levels[levelId] as { stars: number } | undefined)?.stars).toBe(
      stars,
    );
  }

  /** The answer of the sync has, in its `hex` section, these best attempts without powers (RN-COM-116). */
  thenTheAnsweredResultsWithoutPowersAre(levels: LevelsSection['levels']): void {
    expect(this.answeredHex().ranked).toEqual({ levels });
  }

  thenTheAnswerHasTheSection(topology: string): void {
    expect((this.answer as GameProgress).sections[topology]).toBeDefined();
  }

  thenTheStoredProgressIs(userId: string, expected: GameProgress): void {
    expect(this.transactions.progress.get(`${userId}|${expected.gameId}`)).toEqual(expected);
  }

  /** The sync answered what the earlier one answered and left the stored progress as it was. */
  thenTheSyncChangedNothing(): void {
    expect(this.answer).toEqual(this.earlierAnswer);
    expect(this.transactions.progress).toEqual(this.storedBefore);
  }

  thenThereIsNoStoredProgress(): void {
    expect(this.transactions.progress.size).toBe(0);
  }

  /** The rows of the users and variants that were locked, in order (SEC-API-01). */
  thenTheLockedProgressWas(...locked: readonly { userId: string; gameId: GameId }[]): void {
    expect(this.transactions.locked).toEqual(locked);
  }

  thenTheBestAttemptsAreOfTheLevels(...levelIds: readonly string[]): void {
    expect(
      this.bestAttempts()
        .map((attempt) => attempt.levelId)
        .sort(),
    ).toEqual(levelIds);
  }

  thenTheBestAttemptOf(levelId: string, expected: BestAttemptRecord): void {
    expect(this.bestAttempts().find((attempt) => attempt.levelId === levelId)).toEqual(expected);
  }

  thenABestAttemptIs(expected: BestAttemptRecord): void {
    expect(this.bestAttempts()).toContainEqual(expected);
  }

  thenTheNumberOfBestAttemptsIs(count: number): void {
    expect(this.transactions.bestAttempts).toHaveLength(count);
  }

  thenItIsRejectedWith(type: abstract new (...args: never[]) => Error): void {
    expect(this.error).toBeInstanceOf(type);
  }

  thenTheErrorsAre(...errors: readonly FieldError[]): void {
    expect(this.error).toMatchObject({ errors });
  }

  thenAnErrorPointsTo(pointer: string): void {
    const errors = (this.error as { errors?: readonly FieldError[] } | undefined)?.errors ?? [];
    expect(errors.some((error) => error.pointer === pointer && error.code.length > 0)).toBe(true);
  }

  /** No transaction started, so nothing was saved. */
  thenTheSyncNeverStarted(): void {
    expect(this.transactions.runs).toBe(0);
  }

  /** The progress whose shape was checked against its variant, in order. */
  thenTheShapeCheckedWas(...progresses: readonly GameProgress[]): void {
    expect(this.schema.gameProgresses).toEqual(progresses);
  }

  thenTheShapeOfTheVariantWasNotChecked(): void {
    expect(this.schema.gameProgresses).toEqual([]);
  }

  /** The catalog was asked once, for every level that was sent. */
  thenTheCatalogWasAskedOnceFor(...levelIds: readonly string[]): void {
    expect(this.catalog.asked).toHaveLength(1);
    expect([...(this.catalog.asked[0] ?? [])].sort()).toEqual(levelIds);
  }

  thenTheCatalogWasNotAsked(): void {
    expect(this.catalog.asked).toEqual([]);
  }

  private syncProgress(): SyncProgressUseCase {
    this.schema = new FakeProgressSchemaChecker(this.updateErrors, this.shapeErrors);
    const variants = new ProgressVariantRegistry({
      ...progressVariantStrategies(DEFAULT_SCORE_CAPS),
      ...this.extraVariants,
    });
    return new SyncProgressUseCase(
      this.schema,
      variants,
      new PlausibilityPolicy(variants),
      new ProgressConsolidator(variants),
      this.catalog,
      this.transactions,
      new FakeClock(new Date('2026-11-25T12:00:00Z')),
    );
  }

  private answeredHex(): LevelsSection {
    return (this.answer as GameProgress).sections['hex'] as LevelsSection;
  }

  private bestAttempts(): BestAttemptRecord[] {
    return this.transactions.bestAttempts.map(({ attempt }) => attempt);
  }

  private async run(action: () => Promise<unknown>): Promise<void> {
    try {
      this.answer = await action();
    } catch (error) {
      this.error = error;
    }
  }
}
