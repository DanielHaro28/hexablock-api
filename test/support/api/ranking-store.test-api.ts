import { expect } from '@jest/globals';
import type {
  RankedRow,
  RankingScope,
} from '../../../src/modules/leaderboard/application/best-attempt-reader.js';
import type {
  IRankingPolicy,
  RankedResult,
} from '../../../src/modules/leaderboard/domain/ranking-policies.js';
import { PrismaBestAttemptReader } from '../../../src/modules/leaderboard/infrastructure/prisma-best-attempt-reader.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import type { StoredResult } from '../in-memory-best-attempt-reader.js';
import { UserMother } from '../mothers/user.mother.js';
import { IntegrationDatabase, storeUser } from './integration-database.js';

/** A stored result with the id PostgreSQL gave its player. */
type Stored = RankedResult & { readonly name: string };

/**
 * The rankings read from PostgreSQL by `PrismaBestAttemptReader`, as a test sees it (API-04, D-231,
 * ESTRATEGIA-PRUEBAS §5.1).
 *
 * `start()` empties the database; `given…` registers the players by their public name (the email is
 * `<name>@example.com`) and stores their best attempts, and returns this API so the calls chain; a single
 * `when…` reads a page or the position of a player; `then…` checks the answer. It hides the connection and the
 * construction of the reader.
 */
export class RankingStoreTestApi {
  private readonly reader: PrismaBestAttemptReader;
  private readonly arrangements: (() => Promise<void>)[] = [];
  private readonly userIds = new Map<string, string>();
  private readonly stored: Stored[] = [];
  private page: { total: number; rows: RankedRow[] } | undefined;
  private own: RankedRow | null | undefined;

  private constructor(private readonly prisma: PrismaService) {
    this.reader = new PrismaBestAttemptReader(prisma);
  }

  /** A new API over an empty database. */
  static async start(): Promise<RankingStoreTestApi> {
    return new RankingStoreTestApi(await IntegrationDatabase.empty());
  }

  static close(): Promise<void> {
    return IntegrationDatabase.close();
  }

  /** A registered player without results. */
  givenThePlayer(name: string): this {
    this.arrangements.push(async () => {
      await this.userIdOf(name);
    });
    return this;
  }

  /**
   * The best attempts, stored in this order; each player is registered the first time it appears. The level of a
   * result is the one of its scope, or empty for a record.
   */
  givenTheBestAttempts(...results: readonly StoredResult[]): this {
    this.arrangements.push(async () => {
      for (const result of results) await this.store(result);
    });
    return this;
  }

  /**
   * Best attempts reached only with powers: their results without powers are empty, so no ranking may show them
   * (RN-COM-100, 116).
   */
  givenTheBestAttemptsOnlyWithPowers(...results: readonly StoredResult[]): this {
    this.arrangements.push(async () => {
      for (const result of results) await this.store(result, { withPowers: {}, ranked: false });
    });
    return this;
  }

  /**
   * A best attempt whose values came from a game with powers (`withPowers`), while `result` is its result without
   * powers, the one the ranking must show (RN-COM-116).
   */
  givenTheBestAttemptWithPowers(
    result: StoredResult,
    withPowers: Pick<StoredResult, 'stars' | 'timeMs' | 'moves' | 'score'>,
  ): this {
    this.arrangements.push(async () => {
      await this.store(result, { withPowers, ranked: true });
    });
    return this;
  }

  /** A page of the ranking, of 100 from the first position unless the test says otherwise. */
  async whenAPageIsRead(
    scope: RankingScope,
    policy: IRankingPolicy,
    limit = 100,
    offset = 0,
  ): Promise<void> {
    await this.arrange();
    this.page = await this.reader.page(scope, policy, limit, offset);
  }

  async whenThePositionIsAskedOf(
    name: string,
    scope: RankingScope,
    policy: IRankingPolicy,
  ): Promise<void> {
    await this.arrange();
    this.own = await this.reader.positionOf(scope, policy, this.idOf(name));
  }

  thenTheTotalIs(total: number): void {
    expect(this.page?.total).toBe(total);
  }

  thenThePageIs(page: { total: number; rows: RankedRow[] }): void {
    expect(this.page).toEqual(page);
  }

  /** The public names of the page, in order. */
  thenTheNamesAre(...names: readonly string[]): void {
    expect(this.rows().map((row) => row.displayName)).toEqual(names);
  }

  /** The names of the page are the stored results sorted with `compare` of the policy (ARQ-04-API §4). */
  thenTheNamesFollowTheOrderOf(policy: IRankingPolicy): void {
    this.thenTheNamesAre(
      ...[...this.stored].sort((a, b) => policy.compare(a, b)).map((result) => result.name),
    );
  }

  thenTheRanksAndNamesAre(...rows: readonly [number, string][]): void {
    expect(this.rows().map((row) => [row.rank, row.displayName])).toEqual(rows);
  }

  /** The scores the page shows, in order. */
  thenTheScoresAre(...scores: readonly number[]): void {
    expect(this.rows().map((row) => row.result.score)).toEqual(scores);
  }

  /** The rows of a Hexa Fit level, as `[rank, name, stars, timeMs, moves]`. */
  thenTheFitRowsAre(...rows: readonly [number, string, number, number, number][]): void {
    expect(
      this.rows().map((row) => [
        row.rank,
        row.displayName,
        row.result.stars,
        row.result.timeMs,
        row.result.moves,
      ]),
    ).toEqual(rows);
  }

  /** The rows of a global ranking, as `[rank, name, completedLevels, totalStars]`. */
  thenTheGlobalRowsAre(...rows: readonly [number, string, number, number][]): void {
    expect(
      this.rows().map((row) => [
        row.rank,
        row.displayName,
        row.result.completedLevels,
        row.result.totalStars,
      ]),
    ).toEqual(rows);
  }

  /** The position of the player, with the id PostgreSQL gave them and these values of the result. */
  thenTheOwnPositionIs(rank: number, name: string, result: Partial<RankedResult>): void {
    expect(this.own).toEqual({
      rank,
      displayName: name,
      result: expect.objectContaining({
        userId: this.idOf(name),
        ...result,
      }) as unknown as RankedResult,
    });
  }

  thenThereIsNoOwnPosition(): void {
    expect(this.own).toBeNull();
  }

  /** Nothing in the page is an email (RN-COM-106). */
  thenNoRowCarriesTheEmail(): void {
    expect(JSON.stringify(this.page)).not.toContain('@example.com');
  }

  /** The own position matches the rank that the last read page gave to `name`. */
  thenTheOwnPositionMatchesThePageRank(name: string): void {
    const pageRow = this.rows().find((row) => row.displayName === name);
    expect(pageRow).toBeDefined();
    expect(this.own?.rank).toBe(pageRow?.rank);
  }

  private rows(): RankedRow[] {
    return this.page?.rows ?? [];
  }

  /**
   * Stores a best attempt. By default it was reached without powers, so it is also its result without powers; with
   * `withPowers`, those values replace the ones of the best attempt, and `ranked` says whether it keeps `result` as
   * its result without powers.
   */
  private async store(
    { scope, displayName, achievedAt, ...result }: StoredResult,
    { withPowers, ranked }: { withPowers?: Partial<RankedResult>; ranked: boolean } = {
      ranked: true,
    },
  ): Promise<void> {
    const userId = await this.userIdOf(displayName);
    const values = { stars: result.stars, timeMs: result.timeMs, moves: result.moves };
    const at = new Date(achievedAt);
    const best = { ...values, score: result.score, ...withPowers };
    await this.prisma.bestAttempt.create({
      data: {
        userId,
        gameId: scope.gameId,
        topology: scope.topology,
        levelId: scope.levelId ?? '',
        stars: best.stars,
        timeMs: best.timeMs,
        moves: best.moves,
        score: best.score,
        achievedAt: at,
        ...(ranked
          ? {
              rankedStars: values.stars,
              rankedTimeMs: values.timeMs,
              rankedMoves: values.moves,
              rankedScore: result.score,
              rankedAchievedAt: at,
            }
          : {}),
      },
    });
    if (!ranked) return;
    this.stored.push({
      name: displayName,
      userId,
      achievedAt: at.toISOString(),
      ...values,
      score: result.score,
    });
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
