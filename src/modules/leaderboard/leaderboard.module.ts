import { Module } from '@nestjs/common';
import { USE_CASE_ASPECTS } from '../../common/config/aspects.module.js';
import type { UseCaseAspects } from '../../common/config/use-case-aspects.js';
import { CacheAspect } from '../../common/application/aspects/cache.aspect.js';
import { CLOCK, type IClock } from '../../common/application/clock.js';
import type { UseCase } from '../../common/application/use-case.js';
import type { ILevelCatalog } from '../levels/application/level-catalog.js';
import { LEVEL_CATALOG } from '../levels/levels.tokens.js';
import { LevelsModule } from '../levels/levels.module.js';
import type { IBestAttemptReader } from './application/best-attempt-reader.js';
import {
  GetLeaderboardPageUseCase,
  type LeaderboardPage,
  type LeaderboardQuery,
} from './application/get-leaderboard-page.use-case.js';
import { GetLeaderboardUseCase } from './application/get-leaderboard.use-case.js';
import { RankingPolicyRegistry } from './domain/ranking-policy-registry.js';
import { PrismaBestAttemptReader } from './infrastructure/prisma-best-attempt-reader.js';
import {
  BEST_ATTEMPT_READER,
  GET_LEADERBOARD,
  GET_LEADERBOARD_PAGE,
  RANKING_POLICIES,
} from './leaderboard.tokens.js';
import { LeaderboardController } from './presentation/leaderboard.controller.js';

/** How long a page of a ranking is kept (D-42, the contract: "cached for 30 seconds"). */
const PAGE_CACHE_SECONDS = 30;
/** The most pages kept at once: the key has the `limit` and `offset` the client chooses, so memory must be bounded. */
const PAGE_CACHE_ENTRIES = 1000;

/**
 * Composition root of `leaderboard` (layer 4): the read-only port is wired to its Prisma adapter, and the page is
 * wrapped in the cache before it reaches `GetLeaderboardUseCase`, so the controller does not know there is a cache
 * (ARQ-03-API §4). `GetLeaderboardPage` is Cache → Logging → use case, so a cached page is not logged.
 * `GetLeaderboard`, the costly one, is Metrics → Logging → use case and sits outside that cache: it is measured
 * on every call, also when its page comes from the cache, since it still reads the caller's position and checks
 * that the level exists (D-42). The published levels are read through the `ILevelCatalog` that `levels` exports.
 * What differs between variants is the `RankingPolicyRegistry` (api #93): it is built once, and both use cases
 * share it.
 */
@Module({
  imports: [LevelsModule],
  controllers: [LeaderboardController],
  providers: [
    PrismaBestAttemptReader,
    { provide: BEST_ATTEMPT_READER, useExisting: PrismaBestAttemptReader },
    { provide: RANKING_POLICIES, useFactory: () => RankingPolicyRegistry.ofTheSuite() },
    {
      provide: GET_LEADERBOARD_PAGE,
      inject: [BEST_ATTEMPT_READER, RANKING_POLICIES, CLOCK, USE_CASE_ASPECTS],
      useFactory: (
        reader: IBestAttemptReader,
        rankings: RankingPolicyRegistry,
        clock: IClock,
        aspects: UseCaseAspects,
      ) =>
        new CacheAspect(
          aspects.logged('GetLeaderboardPage', new GetLeaderboardPageUseCase(reader, rankings)),
          clock,
          { ttlSeconds: PAGE_CACHE_SECONDS, maxEntries: PAGE_CACHE_ENTRIES },
        ),
    },
    {
      provide: GET_LEADERBOARD,
      inject: [
        GET_LEADERBOARD_PAGE,
        BEST_ATTEMPT_READER,
        LEVEL_CATALOG,
        RANKING_POLICIES,
        USE_CASE_ASPECTS,
      ],
      useFactory: (
        page: UseCase<LeaderboardQuery, LeaderboardPage>,
        reader: IBestAttemptReader,
        catalog: ILevelCatalog,
        rankings: RankingPolicyRegistry,
        aspects: UseCaseAspects,
      ) =>
        aspects.measured(
          'GetLeaderboard',
          new GetLeaderboardUseCase(page, reader, catalog, rankings),
        ),
    },
  ],
})
export class LeaderboardModule {}
