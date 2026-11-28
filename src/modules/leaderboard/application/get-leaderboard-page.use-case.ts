import type { UseCase } from '../../../common/application/use-case.js';
import {
  type LeaderboardEntry,
  RankingPolicies,
  type RankingKind,
} from '../domain/ranking-policies.js';
import type { IBestAttemptReader, RankingScope } from './best-attempt-reader.js';

/** A page of a ranking: the scope, and the page size and start of the contract (D-46). */
export interface LeaderboardQuery extends RankingScope {
  readonly limit: number;
  readonly offset: number;
}

/** The page as the contract answers it (`leaderboard.schema.json`), without the position of the caller. */
export interface LeaderboardPage {
  readonly gameId: RankingScope['gameId'];
  readonly topology: RankingScope['topology'];
  readonly levelId: string | null;
  readonly kind: RankingKind;
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly entries: readonly LeaderboardEntry[];
}

/**
 * The page of a ranking, the same for every caller (RN-COM-100 to 105). It is the part that is cached (D-42), so it
 * never depends on who asks: the own position is added by `GetLeaderboardUseCase`.
 */
export class GetLeaderboardPageUseCase implements UseCase<LeaderboardQuery, LeaderboardPage> {
  constructor(private readonly reader: IBestAttemptReader) {}

  async execute(query: LeaderboardQuery): Promise<LeaderboardPage> {
    const policy = RankingPolicies.for(query.gameId, query.levelId);
    const scope: RankingScope = {
      gameId: query.gameId,
      topology: query.topology,
      levelId: query.levelId,
    };
    const { total, rows } = await this.reader.page(scope, policy, query.limit, query.offset);

    return {
      ...scope,
      kind: policy.kind,
      total,
      limit: query.limit,
      offset: query.offset,
      entries: rows.map((row) => policy.toEntry(row.rank, row.displayName, row.result)),
    };
  }
}
