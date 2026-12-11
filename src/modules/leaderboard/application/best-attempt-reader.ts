import type { Topology } from '../../levels/domain/level-topologies.js';
import type { GameId } from '../../progress/domain/progress.js';
import type { IRankingPolicy, RankedResult } from '../domain/ranking-policies.js';

/** Which ranking: a variant and a topology (D-27) and, in a variant with levels, maybe one level. */
export interface RankingScope {
  readonly gameId: GameId;
  readonly topology: Topology;
  /** `null` for the record of Lines and Merge, or for the global ranking of Fit and Sort (RN-COM-104). */
  readonly levelId: string | null;
}

/** A player in a ranking: the position, the public name and the result that put them there. */
export interface RankedRow {
  readonly rank: number;
  readonly displayName: string;
  readonly result: RankedResult;
}

/**
 * Read-only port of the best attempts (ARQ-03-API §6, I of SOLID): `leaderboard` reads what `progress` writes and
 * cannot change it. It reads only the results without powers (RN-COM-100, 116): a player whose result in the scope
 * was only reached with powers is not in the ranking. The adapter orders with the criteria of the policy, so the positions are the ones the domain
 * defines; it only reads the public name of a user, never the email (RN-COM-106, SEC-API-03).
 */
export interface IBestAttemptReader {
  /** How many players the ranking has, and the rows of the page that starts at `offset`. */
  page(
    scope: RankingScope,
    policy: IRankingPolicy,
    limit: number,
    offset: number,
  ): Promise<{ total: number; rows: RankedRow[] }>;

  /** The row of one user in the whole ranking, or `null` if they have no result in it. */
  positionOf(
    scope: RankingScope,
    policy: IRankingPolicy,
    userId: string,
  ): Promise<RankedRow | null>;
}
