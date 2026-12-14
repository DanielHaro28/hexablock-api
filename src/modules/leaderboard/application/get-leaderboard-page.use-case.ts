import type { UseCase } from '../../../common/application/use-case.js';
import type { RankingKind } from '../domain/ranking-policies.js';
import type { RankingPolicyRegistry } from '../domain/ranking-policy-registry.js';
import type { IBestAttemptReader, RankingScope } from './best-attempt-reader.js';
import {
  type LeaderboardEntry,
  resolveRankingPolicy,
  toLeaderboardEntry,
} from './leaderboard-entry.js';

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
 * never depends on who asks: the own position is added by `GetLeaderboardUseCase`. The policy of the request comes
 * from the registry, so this use case does not change when a variant is added (api #93, D-261).
 */
export class GetLeaderboardPageUseCase implements UseCase<LeaderboardQuery, LeaderboardPage> {
  constructor(
    private readonly reader: IBestAttemptReader,
    private readonly rankings: RankingPolicyRegistry,
  ) {}

  async execute(query: LeaderboardQuery): Promise<LeaderboardPage> {
    const policy = resolveRankingPolicy(this.rankings, query.gameId, query.levelId);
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
      entries: rows.map((row) =>
        toLeaderboardEntry(policy.fields, row.rank, row.displayName, row.result),
      ),
    };
  }
}
