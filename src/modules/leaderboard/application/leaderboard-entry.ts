import { ValidationError } from '../../../common/domain/domain-error.js';
import type { RankedField, RankedResult, RankingPolicy } from '../domain/ranking-policies.js';
import {
  LevelRankingNotAllowedError,
  type RankingPolicyRegistry,
} from '../domain/ranking-policy-registry.js';
import type { GameId } from '../../progress/domain/progress.js';

/** One row of a ranking as the contract shows it (`entry`): position, public name and the shown values. */
export type LeaderboardEntry = { readonly rank: number; readonly displayName: string } & Partial<
  Readonly<Record<RankedField, number>>
>;

/** Formats a domain `RankedResult` into the public `LeaderboardEntry` contract shape (layer 2). */
export function toLeaderboardEntry(
  fields: readonly RankedField[],
  rank: number,
  displayName: string,
  result: RankedResult,
): LeaderboardEntry {
  const entry: Record<string, number | string> = { rank, displayName };
  for (const field of fields) entry[field] = result[field] ?? 0;
  return entry as LeaderboardEntry;
}

export function resolveRankingPolicy(
  rankings: RankingPolicyRegistry,
  gameId: GameId,
  levelId: string | null,
): RankingPolicy {
  try {
    return rankings.policyFor(gameId, levelId);
  } catch (error) {
    if (error instanceof LevelRankingNotAllowedError) {
      throw new ValidationError([{ pointer: '/levelId', code: 'not-allowed' }]);
    }
    throw error;
  }
}

export type { RankingPolicy };
