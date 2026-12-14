import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type {
  AdminLeaderboardRecord,
  AdminLevelRecord,
  AdminOverview,
  AdminPage,
  AdminSpendRecord,
  AdminUserProgressRecord,
  AdminUserRecord,
} from '../application/admin-models.js';
import type {
  IAdminLeaderboardReader,
  IAdminLevelReader,
  IAdminOverviewReader,
  IAdminSpendReader,
  IAdminUserReader,
  NormalizedLeaderboardFilter,
  NormalizedLevelsFilter,
  NormalizedSpendsFilter,
  NormalizedUsersSearch,
} from '../application/admin-readers.js';

function buildPage<T>(
  items: readonly T[],
  total: number,
  limit: number,
  offset: number,
): AdminPage<T> {
  return { items, total, limit, offset };
}

/**
 * Read-only Prisma adapter for all admin queries (issue #125).
 * Every user query uses explicit `select` and never reads `passwordHash`.
 */
@Injectable()
export class PrismaAdminReader
  implements
    IAdminOverviewReader,
    IAdminUserReader,
    IAdminSpendReader,
    IAdminLevelReader,
    IAdminLeaderboardReader
{
  constructor(private readonly prisma: PrismaService) {}

  async readOverview(): Promise<AdminOverview> {
    const [totalUsers, totalLevels, totalSpends, totalBestAttempts] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.level.count(),
      this.prisma.spendEntry.count(),
      this.prisma.bestAttempt.count(),
    ]);
    return { totalUsers, totalLevels, totalSpends, totalBestAttempts };
  }

  async searchUsers(filter: NormalizedUsersSearch): Promise<AdminPage<AdminUserRecord>> {
    const where =
      filter.q === undefined
        ? {}
        : {
            OR: [
              { displayName: { contains: filter.q, mode: 'insensitive' as const } },
              { email: { contains: filter.q, mode: 'insensitive' as const } },
            ],
          };

    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          displayName: true,
          email: true,
          role: true,
          createdAt: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: filter.limit,
        skip: filter.offset,
      }),
    ]);

    return buildPage(
      rows.map((row) => ({
        id: row.id,
        displayName: row.displayName,
        email: row.email,
        role: row.role,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
      filter.limit,
      filter.offset,
    );
  }

  async findUserProgress(userId: string): Promise<AdminUserProgressRecord | undefined> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        displayName: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });
    if (user === null) return undefined;

    const [progressRows, bestAttemptsCount, spendsCount] = await Promise.all([
      this.prisma.progress.findMany({
        where: { userId },
        select: { gameId: true, updatedAt: true, sections: true },
        orderBy: { gameId: 'asc' },
      }),
      this.prisma.bestAttempt.count({ where: { userId } }),
      this.prisma.spendEntry.count({ where: { userId } }),
    ]);

    return {
      user: {
        id: user.id,
        displayName: user.displayName,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt.toISOString(),
      },
      progress: progressRows.map((row) => ({
        gameId: row.gameId,
        updatedAt: row.updatedAt.toISOString(),
        sections: (row.sections ?? {}) as Record<string, unknown>,
      })),
      bestAttemptsCount,
      spendsCount,
    };
  }

  async listSpends(filter: NormalizedSpendsFilter): Promise<AdminPage<AdminSpendRecord>> {
    const where = {
      ...(filter.userId !== undefined ? { userId: filter.userId } : {}),
      ...(filter.kind !== undefined ? { kind: filter.kind } : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.spendEntry.count({ where }),
      this.prisma.spendEntry.findMany({
        where,
        select: {
          id: true,
          userId: true,
          kind: true,
          item: true,
          jars: true,
          units: true,
          createdAt: true,
          user: { select: { displayName: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: filter.limit,
        skip: filter.offset,
      }),
    ]);

    return buildPage(
      rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        displayName: row.user.displayName,
        kind: row.kind,
        item: row.item,
        jars: row.jars,
        units: row.units,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
      filter.limit,
      filter.offset,
    );
  }

  async listLevels(filter: NormalizedLevelsFilter): Promise<AdminPage<AdminLevelRecord>> {
    const where = {
      ...(filter.gameId !== undefined ? { gameId: filter.gameId } : {}),
      ...(filter.topology !== undefined ? { topology: filter.topology } : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.level.count({ where }),
      this.prisma.level.findMany({
        where,
        select: {
          id: true,
          gameId: true,
          topology: true,
          order: true,
          version: true,
          publishedAt: true,
          updatedAt: true,
        },
        orderBy: [{ gameId: 'asc' }, { topology: 'asc' }, { order: 'asc' }, { id: 'asc' }],
        take: filter.limit,
        skip: filter.offset,
      }),
    ]);

    return buildPage(
      rows.map((row) => ({
        id: row.id,
        gameId: row.gameId,
        topology: row.topology,
        order: row.order,
        version: row.version,
        publishedAt: row.publishedAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
      total,
      filter.limit,
      filter.offset,
    );
  }

  async listLeaderboard(
    filter: NormalizedLeaderboardFilter,
  ): Promise<AdminPage<AdminLeaderboardRecord>> {
    const where = {
      rankedAchievedAt: { not: null },
      ...(filter.gameId !== undefined ? { gameId: filter.gameId } : {}),
      ...(filter.topology !== undefined ? { topology: filter.topology } : {}),
      ...(filter.levelId !== undefined ? { levelId: filter.levelId } : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.bestAttempt.count({ where }),
      this.prisma.bestAttempt.findMany({
        where,
        select: {
          id: true,
          userId: true,
          gameId: true,
          topology: true,
          levelId: true,
          rankedStars: true,
          rankedTimeMs: true,
          rankedMoves: true,
          rankedScore: true,
          rankedAchievedAt: true,
          user: { select: { displayName: true } },
        },
        orderBy: [{ rankedAchievedAt: 'desc' }, { id: 'asc' }],
        take: filter.limit,
        skip: filter.offset,
      }),
    ]);

    return buildPage(
      rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        displayName: row.user.displayName,
        gameId: row.gameId,
        topology: row.topology,
        levelId: row.levelId,
        rankedStars: row.rankedStars,
        rankedTimeMs: row.rankedTimeMs,
        rankedMoves: row.rankedMoves,
        rankedScore: row.rankedScore,
        rankedAchievedAt: row.rankedAchievedAt ? row.rankedAchievedAt.toISOString() : null,
      })),
      total,
      filter.limit,
      filter.offset,
    );
  }
}
