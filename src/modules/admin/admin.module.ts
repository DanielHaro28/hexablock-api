import { Module } from '@nestjs/common';
import { LOG_BUFFER_READER, type ILogBufferReader } from '../../common/application/log-buffer.js';
import { USE_CASE_ASPECTS } from '../../common/config/aspects.module.js';
import type { UseCaseAspects } from '../../common/config/use-case-aspects.js';
import {
  ADMIN_LEADERBOARD_READER,
  ADMIN_LEVEL_READER,
  ADMIN_OVERVIEW_READER,
  ADMIN_SPEND_READER,
  ADMIN_USER_READER,
  GET_ADMIN_LOGS,
  GET_ADMIN_OVERVIEW,
  GET_ADMIN_USER_PROGRESS,
  LIST_ADMIN_LEADERBOARD,
  LIST_ADMIN_LEVELS,
  LIST_ADMIN_SPENDS,
  SEARCH_ADMIN_USERS,
} from './admin.tokens.js';
import type {
  IAdminLeaderboardReader,
  IAdminLevelReader,
  IAdminOverviewReader,
  IAdminSpendReader,
  IAdminUserReader,
} from './application/admin-readers.js';
import { GetAdminLogsUseCase } from './application/get-admin-logs.use-case.js';
import { GetAdminOverviewUseCase } from './application/get-admin-overview.use-case.js';
import { GetAdminUserProgressUseCase } from './application/get-admin-user-progress.use-case.js';
import { ListAdminLeaderboardUseCase } from './application/list-admin-leaderboard.use-case.js';
import { ListAdminLevelsUseCase } from './application/list-admin-levels.use-case.js';
import { ListAdminSpendsUseCase } from './application/list-admin-spends.use-case.js';
import { SearchAdminUsersUseCase } from './application/search-admin-users.use-case.js';
import { PrismaAdminReader } from './infrastructure/prisma-admin-reader.js';
import { AdminPanelController } from './presentation/admin-panel.controller.js';
import { AdminController } from './presentation/admin.controller.js';

/** Composition root of `admin` (layer 4): wires read-only ports, aspects, and controllers. */
@Module({
  controllers: [AdminController, AdminPanelController],
  providers: [
    PrismaAdminReader,
    { provide: ADMIN_OVERVIEW_READER, useExisting: PrismaAdminReader },
    { provide: ADMIN_USER_READER, useExisting: PrismaAdminReader },
    { provide: ADMIN_SPEND_READER, useExisting: PrismaAdminReader },
    { provide: ADMIN_LEVEL_READER, useExisting: PrismaAdminReader },
    { provide: ADMIN_LEADERBOARD_READER, useExisting: PrismaAdminReader },
    {
      provide: GET_ADMIN_OVERVIEW,
      inject: [ADMIN_OVERVIEW_READER, USE_CASE_ASPECTS],
      useFactory: (reader: IAdminOverviewReader, aspects: UseCaseAspects) =>
        aspects.logged('GetAdminOverview', new GetAdminOverviewUseCase(reader)),
    },
    {
      provide: GET_ADMIN_LOGS,
      inject: [LOG_BUFFER_READER, USE_CASE_ASPECTS],
      useFactory: (reader: ILogBufferReader, aspects: UseCaseAspects) =>
        aspects.logged('GetAdminLogs', new GetAdminLogsUseCase(reader)),
    },
    {
      provide: SEARCH_ADMIN_USERS,
      inject: [ADMIN_USER_READER, USE_CASE_ASPECTS],
      useFactory: (reader: IAdminUserReader, aspects: UseCaseAspects) =>
        // Never log search queries that could contain a player's email (SEC-WEB-06).
        aspects.logged('SearchAdminUsers', new SearchAdminUsersUseCase(reader), {
          logInput: false,
        }),
    },
    {
      provide: GET_ADMIN_USER_PROGRESS,
      inject: [ADMIN_USER_READER, USE_CASE_ASPECTS],
      useFactory: (reader: IAdminUserReader, aspects: UseCaseAspects) =>
        aspects.logged('GetAdminUserProgress', new GetAdminUserProgressUseCase(reader)),
    },
    {
      provide: LIST_ADMIN_SPENDS,
      inject: [ADMIN_SPEND_READER, USE_CASE_ASPECTS],
      useFactory: (reader: IAdminSpendReader, aspects: UseCaseAspects) =>
        aspects.logged('ListAdminSpends', new ListAdminSpendsUseCase(reader)),
    },
    {
      provide: LIST_ADMIN_LEVELS,
      inject: [ADMIN_LEVEL_READER, USE_CASE_ASPECTS],
      useFactory: (reader: IAdminLevelReader, aspects: UseCaseAspects) =>
        aspects.logged('ListAdminLevels', new ListAdminLevelsUseCase(reader)),
    },
    {
      provide: LIST_ADMIN_LEADERBOARD,
      inject: [ADMIN_LEADERBOARD_READER, USE_CASE_ASPECTS],
      useFactory: (reader: IAdminLeaderboardReader, aspects: UseCaseAspects) =>
        aspects.logged('ListAdminLeaderboard', new ListAdminLeaderboardUseCase(reader)),
    },
  ],
})
export class AdminModule {}
