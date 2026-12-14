import type {
  AdminLeaderboardRecord,
  AdminLevelRecord,
  AdminOverview,
  AdminPage,
  AdminSpendRecord,
  AdminUserProgressRecord,
  AdminUserRecord,
} from './admin-models.js';

export interface NormalizedUsersSearch {
  readonly q?: string;
  readonly limit: number;
  readonly offset: number;
}

export interface NormalizedSpendsFilter {
  readonly userId?: string;
  readonly kind?: string;
  readonly limit: number;
  readonly offset: number;
}

export interface NormalizedLevelsFilter {
  readonly gameId?: string;
  readonly topology?: string;
  readonly limit: number;
  readonly offset: number;
}

export interface NormalizedLeaderboardFilter {
  readonly gameId?: string;
  readonly topology?: string;
  readonly levelId?: string;
  readonly limit: number;
  readonly offset: number;
}

export interface IAdminOverviewReader {
  readOverview(): Promise<AdminOverview>;
}

export interface IAdminUserReader {
  searchUsers(filter: NormalizedUsersSearch): Promise<AdminPage<AdminUserRecord>>;
  findUserProgress(userId: string): Promise<AdminUserProgressRecord | undefined>;
}

export interface IAdminSpendReader {
  listSpends(filter: NormalizedSpendsFilter): Promise<AdminPage<AdminSpendRecord>>;
}

export interface IAdminLevelReader {
  listLevels(filter: NormalizedLevelsFilter): Promise<AdminPage<AdminLevelRecord>>;
}

export interface IAdminLeaderboardReader {
  listLeaderboard(filter: NormalizedLeaderboardFilter): Promise<AdminPage<AdminLeaderboardRecord>>;
}
