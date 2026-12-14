import type { UseCase } from '../../../common/application/use-case.js';
import { NotFoundError } from '../../../common/domain/domain-error.js';
import type { ILevelCatalog } from '../../levels/application/level-catalog.js';
import type { RankingPolicyRegistry } from '../domain/ranking-policy-registry.js';
import type { IBestAttemptReader } from './best-attempt-reader.js';
import type { LeaderboardPage, LeaderboardQuery } from './get-leaderboard-page.use-case.js';
import {
  type LeaderboardEntry,
  resolveRankingPolicy,
  toLeaderboardEntry,
} from './leaderboard-entry.js';

export interface GetLeaderboardInput extends LeaderboardQuery {
  /** The user of a valid token, if one came. Only used for `me`; never from the URL or the query (SEC-API-01). */
  readonly userId?: string;
}

/** The answer of `GET /v1/leaderboard/{gameId}`: the page and the position of the caller (RN-COM-106). */
export interface Leaderboard extends LeaderboardPage {
  readonly me: LeaderboardEntry | null;
}

/**
 * API-04: the ranking of a variant and a topology, or of one level (RN-COM-100 to 107). In order:
 *
 * 1. the kind of ranking for the request (a variant without levels has no ranking by level: 400);
 * 2. a level must be published for that variant and topology (404);
 * 3. the page, which is the same for everyone and is cached (D-42);
 * 4. the position of the caller in the whole ranking, apart from the cache, only when a valid token came.
 *
 * What differs between variants (the policy of the request and whether a level of topology `any` has a ranking in
 * every topology) is the strategy of the variant in the registry, so this use case does not change when a variant
 * is added (api #93, D-260, D-261).
 */
export class GetLeaderboardUseCase implements UseCase<GetLeaderboardInput, Leaderboard> {
  constructor(
    private readonly page: UseCase<LeaderboardQuery, LeaderboardPage>,
    private readonly reader: IBestAttemptReader,
    private readonly catalog: ILevelCatalog,
    private readonly rankings: RankingPolicyRegistry,
  ) {}

  async execute(input: GetLeaderboardInput): Promise<Leaderboard> {
    const policy = resolveRankingPolicy(this.rankings, input.gameId, input.levelId);
    if (input.levelId !== null) await this.checkLevelExists(input);

    // The query is built again without the user, so the cache keeps one page for everyone
    const query: LeaderboardQuery = {
      gameId: input.gameId,
      topology: input.topology,
      levelId: input.levelId,
      limit: input.limit,
      offset: input.offset,
    };
    const page = await this.page.execute(query);
    if (input.userId === undefined) return { ...page, me: null };

    const own = await this.reader.positionOf(query, policy, input.userId);
    return {
      ...page,
      me:
        own === null
          ? null
          : toLeaderboardEntry(policy.fields, own.rank, own.displayName, own.result),
    };
  }

  /**
   * The level must be of the variant and the topology. A level of topology `any`, in a variant whose strategy
   * accepts it (Hexa Sort), is played, and ranked, with every topology (RN-COM-75, D-260).
   */
  private async checkLevelExists(input: GetLeaderboardInput): Promise<void> {
    const levelId = input.levelId as string;
    const level = (await this.catalog.findByIds([levelId])).get(levelId);
    const acceptsAny = this.rankings.for(input.gameId).acceptsAnyTopology;
    const sameTopology =
      level !== undefined &&
      (level.topology === input.topology || (acceptsAny && level.topology === 'any'));
    if (level?.gameId !== input.gameId || !sameTopology) throw new NotFoundError();
  }
}
