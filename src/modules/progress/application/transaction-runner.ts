import type { GameId, GameProgress } from '../domain/progress.js';
import type { BestAttemptColumns } from '../domain/progress-variant-strategy.js';

/**
 * The values of one result as `best_attempts` keeps them: the columns its variant fills (the strategy of the
 * variant, api #93) and the instant.
 */
export interface ResultColumns extends BestAttemptColumns {
  readonly achievedAt: string;
}

/** A best attempt as it is stored in `best_attempts`: one per user, variant, topology and level (`''` for a record). */
export interface BestAttemptRecord extends ResultColumns {
  readonly gameId: GameId;
  readonly topology: string;
  /** The level, or the empty string for the record of a variant without levels. */
  readonly levelId: string;
  /**
   * The result without powers, the only one the ranking reads (RN-COM-100, 116), or `null` when the level was
   * completed only with powers or the record was only reached with them.
   */
  readonly ranked: ResultColumns | null;
}

/** What a sync does inside its transaction. Every call uses the same transaction. */
export interface ProgressUnitOfWork {
  /**
   * Acquires shared row locks (`FOR SHARE`) on the referenced `levels` rows ordered by `id`, so concurrent progress
   * syncs do not block each other while `PUT /v1/levels/{id}` (`FOR UPDATE`) serializes against in-flight syncs
   * before snapshotting `user_level_entitlements` (RN-COM-74, RN-ECO-12).
   */
  lockLevels(levelIds: readonly string[]): Promise<void>;

  /**
   * Locks the row of this user and variant until the transaction ends (`FOR UPDATE`) and returns what is stored,
   * or `undefined` when the user has no progress in the variant yet. Two syncs of the same user wait for each
   * other, so they cannot step on each other (ARQ-04-API §3).
   */
  lockProgress(userId: string, gameId: GameId): Promise<GameProgress | undefined>;

  /** Stores the progress of the variant (creating it or replacing it). */
  saveProgress(userId: string, progress: GameProgress): Promise<void>;

  /** Stores the best attempts, creating or replacing the one of each user, variant, topology and level. */
  saveBestAttempts(userId: string, attempts: readonly BestAttemptRecord[]): Promise<void>;
}

/** Port that runs a piece of work in one transaction: all of it is saved or none of it (ARQ-04-API §3). */
export interface ITransactionRunner {
  /**
   * Runs the work and commits what it saved, or rolls all of it back when it throws.
   * @throws UnauthorizedError (with `invalidToken`) when the user no longer exists: it was deleted while its token
   *   was still valid, so the database refuses its rows.
   */
  run<T>(work: (unit: ProgressUnitOfWork) => Promise<T>): Promise<T>;
}
