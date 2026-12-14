import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../prisma/generated/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import {
  RANKING_TIE_BREAKERS,
  type IRankingPolicy,
  type RankedField,
  type TieBreakerField,
} from '../../leaderboard/domain/ranking-policies.js';
import { RankingPolicyRegistry } from '../../leaderboard/domain/ranking-policy-registry.js';
import type { GameId } from '../../progress/domain/progress.js';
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
      this.prisma.user.count({ where: { role: 'USER' } }),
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
    if (filter.gameId !== undefined) {
      const registry = RankingPolicyRegistry.ofTheSuite();
      const gameId = filter.gameId as GameId;
      if (filter.levelId !== undefined && registry.for(gameId).level === undefined) {
        return buildPage([], 0, filter.limit, filter.offset);
      }
      const policy = registry.policyFor(gameId, filter.levelId ?? null);
      if (policy.kind === 'levelsGlobal') {
        return this.listGlobalLeaderboard(filter, policy);
      }
      return this.listAttemptLeaderboard(filter, policyOrderBy(policy));
    }

    return this.listAttemptLeaderboard(filter, [
      { gameId: 'asc' },
      { topology: 'asc' },
      { levelId: 'asc' },
      { rankedStars: { sort: 'desc', nulls: 'last' } },
      { rankedScore: { sort: 'desc', nulls: 'last' } },
      { rankedTimeMs: 'asc' },
      { rankedMoves: 'asc' },
      { rankedAchievedAt: 'asc' },
      { userId: 'asc' },
    ]);
  }

  private async listAttemptLeaderboard(
    filter: NormalizedLeaderboardFilter,
    orderBy: Prisma.BestAttemptOrderByWithRelationInput[],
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
        orderBy,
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

  private async listGlobalLeaderboard(
    filter: NormalizedLeaderboardFilter,
    policy: IRankingPolicy,
  ): Promise<AdminPage<AdminLeaderboardRecord>> {
    const topologyFilter =
      filter.topology !== undefined
        ? Prisma.sql`AND b.topology = ${filter.topology}`
        : Prisma.empty;
    const includeStars = policy.fields.includes('totalStars');
    const order = [
      ...policy.criteria.map(({ field, direction }) => {
        const col = field === 'completedLevels' ? 'completed_levels' : 'total_stars';
        return `${col} ${direction === 'asc' ? 'ASC' : 'DESC'}`;
      }),
      ...RANKING_TIE_BREAKERS.map(({ field, direction }) => {
        const col = field === 'achievedAt' ? 'ranked_achieved_at' : 'user_id';
        return `${col} ${direction === 'asc' ? 'ASC' : 'DESC'}`;
      }),
    ].join(', ');

    interface GlobalRow {
      id: string;
      user_id: string;
      display_name: string;
      game_id: string;
      topology: string;
      completed_levels: number;
      total_stars: number;
      ranked_achieved_at: Date;
      total: number;
    }

    const base = Prisma.sql`
      SELECT MIN(b.id::text) AS id,
             b.user_id::text AS user_id,
             u.display_name,
             b.game_id,
             b.topology,
             COUNT(*)::int AS completed_levels,
             COALESCE(SUM(b.ranked_stars), 0)::int AS total_stars,
             MAX(b.ranked_achieved_at) AS ranked_achieved_at
      FROM best_attempts b
      JOIN users u ON u.id = b.user_id
      WHERE b.game_id = ${filter.gameId}
        AND b.level_id <> ''
        AND b.ranked_achieved_at IS NOT NULL
        ${topologyFilter}
      GROUP BY b.user_id, u.display_name, b.game_id, b.topology`;

    const rows = await this.prisma.$queryRaw<GlobalRow[]>`
      WITH grouped AS (${base})
      SELECT grouped.*, COUNT(*) OVER ()::int AS total
      FROM grouped
      ORDER BY ${Prisma.raw(order)}
      LIMIT ${filter.limit} OFFSET ${filter.offset}`;

    let total = rows[0]?.total ?? 0;
    if (rows.length === 0 && filter.offset > 0) {
      const [counted] = await this.prisma.$queryRaw<{ total: number }[]>`
        SELECT COUNT(*)::int AS total FROM (${base}) AS grouped`;
      total = counted?.total ?? 0;
    }

    return buildPage(
      rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        displayName: row.display_name,
        gameId: row.game_id,
        topology: row.topology,
        levelId: '',
        rankedStars: includeStars ? row.total_stars : null,
        rankedTimeMs: null,
        rankedMoves: null,
        rankedScore: row.completed_levels,
        rankedAchievedAt: row.ranked_achieved_at.toISOString(),
      })),
      total,
      filter.limit,
      filter.offset,
    );
  }
}

const ATTEMPT_SORT_COLUMNS: Partial<
  Record<RankedField, keyof Prisma.BestAttemptOrderByWithRelationInput>
> = {
  score: 'rankedScore',
  stars: 'rankedStars',
  timeMs: 'rankedTimeMs',
  moves: 'rankedMoves',
};

const TIE_BREAKER_SORT_COLUMNS: Record<
  TieBreakerField,
  keyof Prisma.BestAttemptOrderByWithRelationInput
> = {
  achievedAt: 'rankedAchievedAt',
  userId: 'userId',
};

function policyOrderBy(policy: IRankingPolicy): Prisma.BestAttemptOrderByWithRelationInput[] {
  const order: Prisma.BestAttemptOrderByWithRelationInput[] = [];
  for (const { field, direction } of policy.criteria) {
    const column = ATTEMPT_SORT_COLUMNS[field];
    if (column !== undefined) {
      order.push(
        direction === 'desc'
          ? { [column]: { sort: 'desc', nulls: 'last' } }
          : { [column]: direction },
      );
    }
  }
  for (const { field, direction } of RANKING_TIE_BREAKERS) {
    order.push({ [TIE_BREAKER_SORT_COLUMNS[field]]: direction });
  }
  return order;
}
