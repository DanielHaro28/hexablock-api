import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import type { LogBufferSnapshot } from '../../../common/application/log-buffer.js';
import type { UseCase } from '../../../common/application/use-case.js';
import { Roles } from '../../auth/presentation/roles.decorator.js';
import {
  GET_ADMIN_LOGS,
  GET_ADMIN_OVERVIEW,
  GET_ADMIN_USER_PROGRESS,
  LIST_ADMIN_LEADERBOARD,
  LIST_ADMIN_LEVELS,
  LIST_ADMIN_SPENDS,
  SEARCH_ADMIN_USERS,
} from '../admin.tokens.js';
import type {
  AdminLeaderboardQuery,
  AdminLeaderboardRecord,
  AdminLevelRecord,
  AdminLevelsQuery,
  AdminLogsQuery,
  AdminOverview,
  AdminPage,
  AdminSpendRecord,
  AdminSpendsQuery,
  AdminUserProgressView,
  AdminUsersQuery,
  AdminUserSummary,
} from '../application/admin-models.js';
import {
  AdminLeaderboardQueryDto,
  AdminLevelsQueryDto,
  AdminLogsQueryDto,
  AdminSpendsQueryDto,
  AdminUserIdParamDto,
  AdminUsersQueryDto,
} from './admin-query.dto.js';

/**
 * Read-only HTTP API for the HexaBlock Admin web panel (issue #125).
 * Every route requires a valid JWT with role `ADMIN` (SEC-API-05).
 */
@Controller('v1/admin')
@Roles('ADMIN')
export class AdminController {
  constructor(
    @Inject(GET_ADMIN_OVERVIEW) private readonly getOverview: UseCase<void, AdminOverview>,
    @Inject(GET_ADMIN_LOGS) private readonly getLogs: UseCase<AdminLogsQuery, LogBufferSnapshot>,
    @Inject(SEARCH_ADMIN_USERS)
    private readonly searchUsers: UseCase<AdminUsersQuery, AdminPage<AdminUserSummary>>,
    @Inject(GET_ADMIN_USER_PROGRESS)
    private readonly getUserProgress: UseCase<string, AdminUserProgressView>,
    @Inject(LIST_ADMIN_SPENDS)
    private readonly listSpends: UseCase<AdminSpendsQuery, AdminPage<AdminSpendRecord>>,
    @Inject(LIST_ADMIN_LEVELS)
    private readonly listLevels: UseCase<AdminLevelsQuery, AdminPage<AdminLevelRecord>>,
    @Inject(LIST_ADMIN_LEADERBOARD)
    private readonly listLeaderboard: UseCase<
      AdminLeaderboardQuery,
      AdminPage<AdminLeaderboardRecord>
    >,
  ) {}

  @Get('overview')
  overview(): Promise<AdminOverview> {
    return this.getOverview.execute();
  }

  @Get('logs')
  logs(@Query() query: AdminLogsQueryDto): Promise<LogBufferSnapshot> {
    return this.getLogs.execute(query);
  }

  @Get('users')
  users(@Query() query: AdminUsersQueryDto): Promise<AdminPage<AdminUserSummary>> {
    return this.searchUsers.execute(query);
  }

  @Get('users/:userId/progress')
  userProgress(@Param() params: AdminUserIdParamDto): Promise<AdminUserProgressView> {
    return this.getUserProgress.execute(params.userId);
  }

  @Get('spends')
  spends(@Query() query: AdminSpendsQueryDto): Promise<AdminPage<AdminSpendRecord>> {
    return this.listSpends.execute(query);
  }

  @Get('levels')
  levels(@Query() query: AdminLevelsQueryDto): Promise<AdminPage<AdminLevelRecord>> {
    return this.listLevels.execute(query);
  }

  @Get('leaderboard')
  leaderboard(
    @Query() query: AdminLeaderboardQueryDto,
  ): Promise<AdminPage<AdminLeaderboardRecord>> {
    return this.listLeaderboard.execute(query);
  }
}
