import { expect } from '@jest/globals';
import type { RankingScope } from '../../../src/modules/leaderboard/application/best-attempt-reader.js';
import { GetLeaderboardPageUseCase } from '../../../src/modules/leaderboard/application/get-leaderboard-page.use-case.js';
import {
  GetLeaderboardUseCase,
  type Leaderboard,
} from '../../../src/modules/leaderboard/application/get-leaderboard.use-case.js';
import type { LeaderboardEntry } from '../../../src/modules/leaderboard/application/leaderboard-entry.js';
import type { RankingKind } from '../../../src/modules/leaderboard/domain/ranking-policies.js';
import {
  type IRankingVariantStrategy,
  RankingPolicyRegistry,
  rankingVariantStrategies,
} from '../../../src/modules/leaderboard/domain/ranking-policy-registry.js';
import type { CatalogEntry } from '../../../src/modules/levels/application/level-catalog.js';
import type { GameId } from '../../../src/modules/progress/domain/progress.js';
import { InMemoryLevelCatalog } from '../fake-level-catalog.js';
import { FIFTH_GAME_ID, fifthVariantRanking } from '../fifth-variant-ranking.js';
import { InMemoryBestAttemptReader, type StoredResult } from '../in-memory-best-attempt-reader.js';
import { BestAttemptMother } from '../mothers/best-attempt.mother.js';

/** What a request of the ranking asks: the ranking, the page and, if a valid token came, the user. */
export interface RankingRequest extends RankingScope {
  readonly limit?: number;
  readonly offset?: number;
  readonly userId?: string;
}

/**
 * The ranking of a variant and a topology, or of one level, as a test sees it (API-04, D-231,
 * ESTRATEGIA-PRUEBAS §5.1).
 *
 * `given…` stores the best attempts of the players and publishes levels, and returns this API so the calls chain;
 * a single `when…` asks for one ranking; `then…` checks the answer or the error. It hides the fakes and the
 * construction of `GetLeaderboardUseCase` and its page. The variants are the four of the suite, unless
 * `givenAFifthVariant` adds one.
 */
export class LeaderboardTestApi {
  private readonly reader = new InMemoryBestAttemptReader();
  private readonly catalog = new InMemoryLevelCatalog();
  private readonly extraVariants: Partial<Record<GameId, IRankingVariantStrategy>> = {};
  private answer: Leaderboard | undefined;
  private error: unknown;

  /** E-COM-3: Ana, Beto and Caro completed the published Hexa Fit level `fit-hex-003`. */
  givenTheRankingOfECom3(): this {
    this.catalog.publish('fit-hex-003', 'hexa-fit', 'hex');
    return this.givenTheBestAttempts(
      BestAttemptMother.fitLevel({ name: 'Ana', stars: 3, timeMs: 50000, moves: 4 }),
      BestAttemptMother.fitLevel({ name: 'Beto', stars: 3, timeMs: 50000, moves: 3 }),
      BestAttemptMother.fitLevel({ name: 'Caro', stars: 2, timeMs: 30000, moves: 6 }),
    );
  }

  /**
   * A fifth variant is registered with its own ranking strategy (`fifthVariantRanking`), and its level
   * `fifth-any-001` is published with topology `any` (api #93, D-261). Nothing else of `leaderboard` changes.
   */
  givenAFifthVariant(): this {
    this.extraVariants[FIFTH_GAME_ID] = fifthVariantRanking();
    this.catalog.publish('fifth-any-001', FIFTH_GAME_ID as CatalogEntry['gameId'], 'any');
    return this;
  }

  givenTheBestAttempts(...results: readonly StoredResult[]): this {
    this.reader.results.push(...results);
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

  /** Asks for a page of 20 from the first position, unless the request says otherwise. */
  async whenTheRankingIsAsked({
    limit = 20,
    offset = 0,
    ...request
  }: RankingRequest): Promise<void> {
    const rankings = new RankingPolicyRegistry({
      ...rankingVariantStrategies(),
      ...this.extraVariants,
    });
    const leaderboard = new GetLeaderboardUseCase(
      new GetLeaderboardPageUseCase(this.reader, rankings),
      this.reader,
      this.catalog,
      rankings,
    );
    try {
      this.answer = await leaderboard.execute({ ...request, limit, offset });
    } catch (error) {
      this.error = error;
    }
  }

  thenTheAnswerIs(expected: Leaderboard): void {
    expect(this.error).toBeUndefined();
    expect(this.answer).toEqual(expected);
  }

  thenTheKindIs(kind: RankingKind): void {
    expect(this.answer?.kind).toBe(kind);
  }

  thenTheLevelIs(levelId: string | null): void {
    expect(this.answer?.levelId).toBe(levelId);
  }

  thenTheTotalIs(total: number): void {
    expect(this.answer?.total).toBe(total);
  }

  thenTheEntriesAre(entries: readonly LeaderboardEntry[]): void {
    expect(this.answer?.entries).toEqual(entries);
  }

  thenThePageHasEntries(count: number): void {
    expect(this.answer?.entries).toHaveLength(count);
  }

  thenTheRanksAre(...ranks: readonly number[]): void {
    expect(this.answer?.entries.map((entry) => entry.rank)).toEqual(ranks);
  }

  thenTheOwnPositionIs(entry: LeaderboardEntry): void {
    expect(this.answer?.me).toEqual(entry);
  }

  thenThereIsNoOwnPosition(): void {
    expect(this.answer?.me).toBeNull();
  }

  thenItIsRejectedWith(type: abstract new (...args: never[]) => Error): void {
    expect(this.error).toBeInstanceOf(type);
  }

  thenItRejectsTheField(pointer: string, code: string): void {
    expect(this.error).toMatchObject({ errors: [{ pointer, code }] });
  }
}
