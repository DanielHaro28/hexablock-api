import { ValidationError } from '../../../common/domain/domain-error.js';
import type { GameId } from '../../progress/domain/progress.js';

/** The four kinds of ranking of the contract (`kind` of `leaderboard.schema.json`). */
export type RankingKind = 'highScore' | 'fitLevel' | 'sortLevel' | 'levelsGlobal';

/** The values a ranking can compare and show. */
export type RankedField = 'score' | 'stars' | 'timeMs' | 'moves' | 'completedLevels' | 'totalStars';

/** One step of the order: a value and whether more (`desc`) or less (`asc`) is better. */
export interface RankingCriterion {
  readonly field: RankedField;
  readonly direction: 'asc' | 'desc';
}

/**
 * The result of one player as a ranking compares it: the best attempt of a level or the record, or, for the global
 * ranking of a variant with levels, the totals of the player. `achievedAt` is when it was reached (for the totals,
 * the last result that counts).
 */
export interface RankedResult {
  readonly userId: string;
  readonly achievedAt: string;
  readonly score?: number | null;
  readonly stars?: number | null;
  readonly timeMs?: number | null;
  readonly moves?: number | null;
  readonly completedLevels?: number | null;
  readonly totalStars?: number | null;
}

/** One row of a ranking as the contract shows it (`entry`): position, public name and the shown values. */
export type LeaderboardEntry = { readonly rank: number; readonly displayName: string } & Partial<
  Readonly<Record<RankedField, number>>
>;

/**
 * Strategy of the order of one kind of ranking (ARQ-03-API §2, RNF-12). The order is a list of criteria and not
 * only a comparison, so the database can sort with the same list (ARQ-04-API §4) and both orders are the same.
 */
export interface IRankingPolicy {
  readonly kind: RankingKind;
  /** In order. After them, ties go to who achieved it first and then to the user id (RN-COM-105). */
  readonly criteria: readonly RankingCriterion[];
  /** The values an entry shows, besides the position and the name. */
  readonly fields: readonly RankedField[];
  /** Negative when `a` goes before `b`. Never 0 for two different users, so positions are unique. */
  compare(a: RankedResult, b: RankedResult): number;
  /** The entry of the contract for a result in position `rank`. */
  toEntry(rank: number, displayName: string, result: RankedResult): LeaderboardEntry;
}

/** The order of every policy: its criteria, then the date (RN-COM-105), then the user id (ARQ-04-API §4). */
abstract class CriteriaRanking implements IRankingPolicy {
  abstract readonly kind: RankingKind;
  abstract readonly criteria: readonly RankingCriterion[];

  get fields(): readonly RankedField[] {
    return this.criteria.map((criterion) => criterion.field);
  }

  compare(a: RankedResult, b: RankedResult): number {
    for (const { field, direction } of this.criteria) {
      const difference = (a[field] ?? 0) - (b[field] ?? 0);
      if (difference !== 0) return direction === 'asc' ? difference : -difference;
    }
    const byDate = Date.parse(a.achievedAt) - Date.parse(b.achievedAt);
    if (byDate !== 0) return byDate;
    return a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0;
  }

  toEntry(rank: number, displayName: string, result: RankedResult): LeaderboardEntry {
    const entry: Record<string, number | string> = { rank, displayName };
    for (const field of this.fields) entry[field] = result[field] ?? 0;
    return entry as LeaderboardEntry;
  }
}

/** Hexa Lines and Hexa Merge: the highest record first (RN-COM-101). */
export class EndlessRanking extends CriteriaRanking {
  readonly kind = 'highScore';
  readonly criteria = [{ field: 'score', direction: 'desc' }] as const;
}

/** Hexa Fit, by level: stars, then time, then moves, all of the same best attempt (RN-COM-102, P-07). */
export class FitLevelRanking extends CriteriaRanking {
  readonly kind = 'fitLevel';
  readonly criteria = [
    { field: 'stars', direction: 'desc' },
    { field: 'timeMs', direction: 'asc' },
    { field: 'moves', direction: 'asc' },
  ] as const;
}

/** Hexa Sort, by level: fewer moves first; the score only breaks the tie (RN-COM-103, D-04). */
export class SortLevelRanking extends CriteriaRanking {
  readonly kind = 'sortLevel';
  readonly criteria = [
    { field: 'moves', direction: 'asc' },
    { field: 'score', direction: 'desc' },
  ] as const;
}

/** A variant with levels, without a level: completed levels and, only in Hexa Fit, total stars (RN-COM-104). */
export class LevelsGlobalRanking extends CriteriaRanking {
  readonly kind = 'levelsGlobal';
  readonly criteria: readonly RankingCriterion[];

  constructor(withStars: boolean) {
    super();
    this.criteria = withStars
      ? [
          { field: 'completedLevels', direction: 'desc' },
          { field: 'totalStars', direction: 'desc' },
        ]
      : [{ field: 'completedLevels', direction: 'desc' }];
  }
}

/** Factory Method of the ranking of a request (ARQ-03-API §5): by variant, and by whether a level was asked for. */
export const RankingPolicies = {
  for(gameId: GameId, levelId: string | null): IRankingPolicy {
    if (gameId === 'hexa-lines' || gameId === 'hexa-merge') {
      // A variant without levels has no ranking by level
      if (levelId !== null)
        throw new ValidationError([{ pointer: '/levelId', code: 'not-allowed' }]);
      return new EndlessRanking();
    }
    if (levelId === null) return new LevelsGlobalRanking(gameId === 'hexa-fit');
    return gameId === 'hexa-fit' ? new FitLevelRanking() : new SortLevelRanking();
  },
};
