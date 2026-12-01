import { Module } from '@nestjs/common';
import { CacheAspect } from '../../common/application/aspects/cache.aspect.js';
import { CLOCK, type IClock } from '../../common/application/clock.js';
import type { UseCase } from '../../common/application/use-case.js';
import { SystemClock } from '../../common/infrastructure/system-clock.js';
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
import { PrismaBestAttemptReader } from './infrastructure/prisma-best-attempt-reader.js';
import {
  BEST_ATTEMPT_READER,
  GET_LEADERBOARD,
  GET_LEADERBOARD_PAGE,
} from './leaderboard.tokens.js';
import { LeaderboardController } from './presentation/leaderboard.controller.js';

/** How long a page of a ranking is kept (D-42, the contract: "cached for 30 seconds"). */
const PAGE_CACHE_SECONDS = 30;
/** The most pages kept at once: the key has the `limit` and `offset` the client chooses, so memory must be bounded. */
const PAGE_CACHE_ENTRIES = 1000;

/**
 * Composition root of `leaderboard` (layer 4): the read-only port is wired to its Prisma adapter, and the page is
 * wrapped in the cache before it reaches `GetLeaderboardUseCase`, so the controller does not know there is a cache
 * (ARQ-03-API §4). The published levels are read through the `ILevelCatalog` that `levels` exports.
 */
@Module({
  imports: [LevelsModule],
  controllers: [LeaderboardController],
  providers: [
    PrismaBestAttemptReader,
    { provide: BEST_ATTEMPT_READER, useExisting: PrismaBestAttemptReader },
    { provide: CLOCK, useClass: SystemClock },
    {
      provide: GET_LEADERBOARD_PAGE,
      inject: [BEST_ATTEMPT_READER, CLOCK],
      useFactory: (reader: IBestAttemptReader, clock: IClock) =>
        new CacheAspect(new GetLeaderboardPageUseCase(reader), clock, {
          ttlSeconds: PAGE_CACHE_SECONDS,
          maxEntries: PAGE_CACHE_ENTRIES,
        }),
    },
    {
      provide: GET_LEADERBOARD,
      inject: [GET_LEADERBOARD_PAGE, BEST_ATTEMPT_READER, LEVEL_CATALOG],
      useFactory: (
        page: UseCase<LeaderboardQuery, LeaderboardPage>,
        reader: IBestAttemptReader,
        catalog: ILevelCatalog,
      ) => new GetLeaderboardUseCase(page, reader, catalog),
    },
  ],
})
export class LeaderboardModule {}
