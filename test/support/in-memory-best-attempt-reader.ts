import type {
  IBestAttemptReader,
  RankedRow,
  RankingScope,
} from '../../src/modules/leaderboard/application/best-attempt-reader.js';
import type {
  IRankingPolicy,
  RankedResult,
} from '../../src/modules/leaderboard/domain/ranking-policies.js';

/** A result stored for one scope, with the public name of its player. */
export interface StoredResult extends RankedResult {
  readonly displayName: string;
  readonly scope: RankingScope;
}

/**
 * Hand-written fake of `IBestAttemptReader` (D-56): the results in memory, ordered with the policy, the way the
 * Prisma adapter orders them in SQL.
 */
export class InMemoryBestAttemptReader implements IBestAttemptReader {
  pageCalls = 0;

  constructor(readonly results: StoredResult[] = []) {}

  page(
    scope: RankingScope,
    policy: IRankingPolicy,
    limit: number,
    offset: number,
  ): Promise<{ total: number; rows: RankedRow[] }> {
    this.pageCalls += 1;
    const ranked = this.ranked(scope, policy);
    return Promise.resolve({ total: ranked.length, rows: ranked.slice(offset, offset + limit) });
  }

  positionOf(
    scope: RankingScope,
    policy: IRankingPolicy,
    userId: string,
  ): Promise<RankedRow | null> {
    return Promise.resolve(
      this.ranked(scope, policy).find((row) => row.result.userId === userId) ?? null,
    );
  }

  private ranked(scope: RankingScope, policy: IRankingPolicy): RankedRow[] {
    return this.results
      .filter(
        (stored) =>
          stored.scope.gameId === scope.gameId &&
          stored.scope.topology === scope.topology &&
          stored.scope.levelId === scope.levelId,
      )
      .sort((a, b) => policy.compare(a, b))
      .map((stored, index) => ({
        rank: index + 1,
        displayName: stored.displayName,
        result: stored,
      }));
  }
}
