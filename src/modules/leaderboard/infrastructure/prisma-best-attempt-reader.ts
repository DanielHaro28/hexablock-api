import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../prisma/generated/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type {
  IBestAttemptReader,
  RankedRow,
  RankingScope,
} from '../application/best-attempt-reader.js';
import {
  type IRankingPolicy,
  RANKING_TIE_BREAKERS,
  type RankedField,
  type TieBreakerField,
} from '../domain/ranking-policies.js';

/**
 * The column of each value in the results of the query. It is the only text that goes into the SQL without being a
 * parameter, and it comes from this fixed list, never from the request (SEC-WEB-05).
 */
const COLUMNS: Readonly<Record<RankedField, string>> = {
  score: 'score',
  stars: 'stars',
  timeMs: 'time_ms',
  moves: 'moves',
  completedLevels: 'completed_levels',
  totalStars: 'total_stars',
};

const TIE_BREAKER_COLUMNS: Readonly<Record<TieBreakerField, string>> = {
  achievedAt: 'achieved_at',
  userId: 'user_id',
};

interface ResultRow {
  user_id: string;
  display_name: string;
  score: number | null;
  stars: number | null;
  time_ms: number | null;
  moves: number | null;
  completed_levels: number | null;
  total_stars: number | null;
  achieved_at: Date;
  rank: number;
}

/**
 * Adapter of `IBestAttemptReader` (ARQ-04-API §4). The positions come from `ROW_NUMBER()` over the order of the
 * policy, so a page and the own position use the same order, and the order is the one of the domain: each criterion
 * of the policy, then `achieved_at` and `user_id` (RN-COM-105). Only `display_name` is read from `users`; the email
 * never enters the query (RN-COM-106, SEC-API-03).
 */
@Injectable()
export class PrismaBestAttemptReader implements IBestAttemptReader {
  constructor(private readonly prisma: PrismaService) {}

  async page(
    scope: RankingScope,
    policy: IRankingPolicy,
    limit: number,
    offset: number,
  ): Promise<{ total: number; rows: RankedRow[] }> {
    const results = resultsOf(scope, policy);
    // `count(*) OVER ()` is computed before `LIMIT` and `OFFSET`, so every row of the page carries the size of the
    // whole ranking and one query answers both
    const rows = await this.prisma.$queryRaw<(ResultRow & { total: number })[]>`
      WITH ranked AS (${ranked(results, policy)})
      SELECT ranked.*, count(*) OVER ()::int AS total
      FROM ranked ORDER BY rank LIMIT ${limit} OFFSET ${offset}`;
    const [first] = rows;
    if (first !== undefined) return { total: first.total, rows: rows.map(toRankedRow) };
    // No row carries the total when the page is empty. A page that starts at the first position (the contract asks
    // for `limit` >= 1) is empty only when the ranking is; one past the end still answers the total, and only this
    // rare case costs a second query
    const emptyRanking = offset === 0 && limit > 0;
    return { total: emptyRanking ? 0 : await this.count(results), rows: [] };
  }

  async positionOf(
    scope: RankingScope,
    policy: IRankingPolicy,
    userId: string,
  ): Promise<RankedRow | null> {
    const rows = await this.prisma.$queryRaw<ResultRow[]>`
      WITH ranked AS (${ranked(resultsOf(scope, policy), policy)})
      SELECT * FROM ranked WHERE user_id = ${userId}::uuid`;
    const [row] = rows;
    return row === undefined ? null : toRankedRow(row);
  }

  /** The size of the whole ranking. */
  private async count(results: Prisma.Sql): Promise<number> {
    const [counted] = await this.prisma.$queryRaw<{ total: number }[]>`
      SELECT count(*)::int AS total FROM (${results}) AS results`;
    return counted?.total ?? 0;
  }
}

/**
 * One row per player with the values the policy compares. Only the results without powers count (RN-COM-100, 116):
 * the `ranked_*` columns, and a row without them (a level completed only with powers, a record only reached with
 * them) is left out. By level or record: the best attempt without powers of that level (a record has
 * `level_id = ''`). Global: the totals of the levels of the variant and topology (RN-COM-104), dated with the last
 * of them.
 */
function resultsOf(scope: RankingScope, policy: IRankingPolicy): Prisma.Sql {
  if (policy.kind === 'levelsGlobal') {
    return Prisma.sql`
      SELECT b.user_id, u.display_name,
             NULL::int AS score, NULL::int AS stars, NULL::int AS time_ms, NULL::int AS moves,
             count(*)::int AS completed_levels, COALESCE(sum(b.ranked_stars), 0)::int AS total_stars,
             max(b.ranked_achieved_at) AS achieved_at
      FROM best_attempts b JOIN users u ON u.id = b.user_id
      WHERE b.game_id = ${scope.gameId} AND b.topology = ${scope.topology} AND b.level_id <> ''
        AND b.ranked_achieved_at IS NOT NULL
      GROUP BY b.user_id, u.display_name`;
  }
  return Prisma.sql`
    SELECT b.user_id, u.display_name, b.ranked_score AS score, b.ranked_stars AS stars,
           b.ranked_time_ms AS time_ms, b.ranked_moves AS moves,
           NULL::int AS completed_levels, NULL::int AS total_stars, b.ranked_achieved_at AS achieved_at
    FROM best_attempts b JOIN users u ON u.id = b.user_id
    WHERE b.game_id = ${scope.gameId} AND b.topology = ${scope.topology}
      AND b.level_id = ${scope.levelId ?? ''} AND b.ranked_achieved_at IS NOT NULL`;
}

/** The results with their position. A missing value counts as 0, like in `compare` of the domain. */
function ranked(results: Prisma.Sql, policy: IRankingPolicy): Prisma.Sql {
  const order = [
    ...policy.criteria.map(
      ({ field, direction }) =>
        `COALESCE(${COLUMNS[field]}, 0) ${direction === 'asc' ? 'ASC' : 'DESC'}`,
    ),
    ...RANKING_TIE_BREAKERS.map(
      ({ field, direction }) =>
        `${TIE_BREAKER_COLUMNS[field]} ${direction === 'asc' ? 'ASC' : 'DESC'}`,
    ),
  ].join(', ');
  return Prisma.sql`
    SELECT results.*, ROW_NUMBER() OVER (ORDER BY ${Prisma.raw(order)})::int AS rank
    FROM (${results}) AS results`;
}

function toRankedRow(row: ResultRow): RankedRow {
  return {
    rank: row.rank,
    displayName: row.display_name,
    result: {
      userId: row.user_id,
      achievedAt: row.achieved_at.toISOString(),
      score: row.score,
      stars: row.stars,
      timeMs: row.time_ms,
      moves: row.moves,
      completedLevels: row.completed_levels,
      totalStars: row.total_stars,
    },
  };
}
