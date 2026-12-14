import type { NewLogEntry } from '../../../src/common/application/log-buffer.js';
import { InMemoryLogBuffer } from '../../../src/common/infrastructure/in-memory-log-buffer.js';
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
  AdminUserProgressRecord,
  AdminUserRecord,
  AdminUsersQuery,
} from '../../../src/modules/admin/application/admin-models.js';
import type {
  IAdminLeaderboardReader,
  IAdminLevelReader,
  IAdminOverviewReader,
  IAdminSpendReader,
  IAdminUserReader,
} from '../../../src/modules/admin/application/admin-readers.js';
import { GetAdminLogsUseCase } from '../../../src/modules/admin/application/get-admin-logs.use-case.js';
import { GetAdminOverviewUseCase } from '../../../src/modules/admin/application/get-admin-overview.use-case.js';
import { GetAdminUserProgressUseCase } from '../../../src/modules/admin/application/get-admin-user-progress.use-case.js';
import { ListAdminLeaderboardUseCase } from '../../../src/modules/admin/application/list-admin-leaderboard.use-case.js';
import { ListAdminLevelsUseCase } from '../../../src/modules/admin/application/list-admin-levels.use-case.js';
import { ListAdminSpendsUseCase } from '../../../src/modules/admin/application/list-admin-spends.use-case.js';
import { SearchAdminUsersUseCase } from '../../../src/modules/admin/application/search-admin-users.use-case.js';

interface FakeAdminStore {
  overview: AdminOverview;
  users: AdminUserRecord[];
  progressByUser: Map<string, Omit<AdminUserProgressRecord, 'user'>>;
  spends: AdminSpendRecord[];
  levels: AdminLevelRecord[];
  leaderboard: AdminLeaderboardRecord[];
}

function paginate<T>(items: readonly T[], limit: number, offset: number): AdminPage<T> {
  return {
    items: items.slice(offset, offset + limit),
    total: items.length,
    limit,
    offset,
  };
}

/**
 * Unit Testing API for the `admin` module (D-231, D-56): wraps all 7 read-only use cases
 * over hand-written in-memory fakes so unit tests never construct use cases directly.
 */
export class AdminTestApi {
  private readonly logBuffer = new InMemoryLogBuffer(50);

  private readonly store: FakeAdminStore = {
    overview: { totalUsers: 0, totalLevels: 0, totalSpends: 0, totalBestAttempts: 0 },
    users: [],
    progressByUser: new Map(),
    spends: [],
    levels: [],
    leaderboard: [],
  };

  private readonly overviewReader: IAdminOverviewReader = {
    readOverview: async () => this.store.overview,
  };

  private readonly userReader: IAdminUserReader = {
    searchUsers: async (query) => {
      const q = query.q?.toLowerCase();
      const matched = q
        ? this.store.users.filter(
            (u) => u.displayName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
          )
        : this.store.users;
      return paginate(matched, query.limit, query.offset);
    },
    findUserProgress: async (userId) => {
      const user = this.store.users.find((u) => u.id === userId);
      if (user === undefined) return undefined;
      const details = this.store.progressByUser.get(userId) ?? {
        progress: [],
        bestAttemptsCount: 0,
        spendsCount: 0,
      };
      return { user, ...details };
    },
  };

  private readonly spendReader: IAdminSpendReader = {
    listSpends: async (query) => {
      const matched = this.store.spends.filter(
        (s) =>
          (query.userId === undefined || s.userId === query.userId) &&
          (query.kind === undefined || s.kind === query.kind),
      );
      return paginate(matched, query.limit, query.offset);
    },
  };

  private readonly levelReader: IAdminLevelReader = {
    listLevels: async (query) => {
      const matched = this.store.levels.filter(
        (l) =>
          (query.gameId === undefined || l.gameId === query.gameId) &&
          (query.topology === undefined || l.topology === query.topology),
      );
      return paginate(matched, query.limit, query.offset);
    },
  };

  private readonly leaderboardReader: IAdminLeaderboardReader = {
    listLeaderboard: async (query) => {
      const matched = this.store.leaderboard.filter(
        (e) =>
          (query.gameId === undefined || e.gameId === query.gameId) &&
          (query.topology === undefined || e.topology === query.topology) &&
          (query.levelId === undefined || e.levelId === query.levelId),
      );
      return paginate(matched, query.limit, query.offset);
    },
  };

  givenOverview(overview: AdminOverview): this {
    this.store.overview = overview;
    return this;
  }

  givenLogs(entries: readonly NewLogEntry[]): this {
    for (const entry of entries) this.logBuffer.append(entry);
    return this;
  }

  givenUsers(users: AdminUserRecord[]): this {
    this.store.users = [...users];
    return this;
  }

  givenUserProgress(userId: string, details: Omit<AdminUserProgressRecord, 'user'>): this {
    this.store.progressByUser.set(userId, details);
    return this;
  }

  givenSpends(spends: AdminSpendRecord[]): this {
    this.store.spends = [...spends];
    return this;
  }

  givenLevels(levels: AdminLevelRecord[]): this {
    this.store.levels = [...levels];
    return this;
  }

  givenLeaderboard(entries: AdminLeaderboardRecord[]): this {
    this.store.leaderboard = [...entries];
    return this;
  }

  whenGettingOverview() {
    return new GetAdminOverviewUseCase(this.overviewReader).execute();
  }

  whenGettingLogs(query: AdminLogsQuery = {}) {
    return new GetAdminLogsUseCase(this.logBuffer).execute(query);
  }

  whenSearchingUsers(query: AdminUsersQuery = {}) {
    return new SearchAdminUsersUseCase(this.userReader).execute(query);
  }

  whenGettingUserProgress(userId: string) {
    return new GetAdminUserProgressUseCase(this.userReader).execute(userId);
  }

  whenListingSpends(query: AdminSpendsQuery = {}) {
    return new ListAdminSpendsUseCase(this.spendReader).execute(query);
  }

  whenListingLevels(query: AdminLevelsQuery = {}) {
    return new ListAdminLevelsUseCase(this.levelReader).execute(query);
  }

  whenListingLeaderboard(query: AdminLeaderboardQuery = {}) {
    return new ListAdminLeaderboardUseCase(this.leaderboardReader).execute(query);
  }
}
