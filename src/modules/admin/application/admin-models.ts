import type { LogEntryLevel } from '../../../common/application/log-buffer.js';

export type AdminUserRole = 'USER' | 'ADMIN';

export interface AdminOverview {
  readonly totalUsers: number;
  readonly totalLevels: number;
  readonly totalSpends: number;
  readonly totalBestAttempts: number;
}

export interface AdminLogsQuery {
  readonly level?: LogEntryLevel;
  readonly correlationId?: string;
  readonly q?: string;
  readonly limit?: number;
}

export interface AdminPage<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
}

/** Internal record returned by the persistence reader before masking email. */
export interface AdminUserRecord {
  readonly id: string;
  readonly displayName: string;
  readonly email: string;
  readonly role: AdminUserRole;
  readonly createdAt: string;
}

/** Public admin DTO with masked email (never raw email or passwordHash). */
export interface AdminUserSummary {
  readonly id: string;
  readonly displayName: string;
  readonly emailMasked: string;
  readonly role: AdminUserRole;
  readonly createdAt: string;
}

export interface AdminUsersQuery {
  readonly q?: string;
  readonly limit?: number;
  readonly offset?: number;
}

export interface AdminUserProgressItem {
  readonly gameId: string;
  readonly updatedAt: string;
  readonly sections: Record<string, unknown>;
}

export interface AdminUserProgressRecord {
  readonly user: AdminUserRecord;
  readonly progress: readonly AdminUserProgressItem[];
  readonly bestAttemptsCount: number;
  readonly spendsCount: number;
}

export interface AdminUserProgressView {
  readonly user: AdminUserSummary;
  readonly progress: readonly AdminUserProgressItem[];
  readonly bestAttemptsCount: number;
  readonly spendsCount: number;
}

export interface AdminSpendRecord {
  readonly id: string;
  readonly userId: string;
  readonly displayName: string;
  readonly kind: string;
  readonly item: string;
  readonly jars: number;
  readonly units: number;
  readonly createdAt: string;
}

export interface AdminSpendsQuery {
  readonly userId?: string;
  readonly kind?: string;
  readonly limit?: number;
  readonly offset?: number;
}

export interface AdminLevelRecord {
  readonly id: string;
  readonly gameId: string;
  readonly topology: string;
  readonly order: number;
  readonly version: number;
  readonly publishedAt: string;
  readonly updatedAt: string;
}

export interface AdminLevelsQuery {
  readonly gameId?: string;
  readonly topology?: string;
  readonly limit?: number;
  readonly offset?: number;
}

export interface AdminLeaderboardRecord {
  readonly id: string;
  readonly userId: string;
  readonly displayName: string;
  readonly gameId: string;
  readonly topology: string;
  readonly levelId: string;
  readonly rankedStars: number | null;
  readonly rankedTimeMs: number | null;
  readonly rankedMoves: number | null;
  readonly rankedScore: number | null;
  readonly rankedAchievedAt: string | null;
}

export interface AdminLeaderboardQuery {
  readonly gameId?: string;
  readonly topology?: string;
  readonly levelId?: string;
  readonly limit?: number;
  readonly offset?: number;
}
