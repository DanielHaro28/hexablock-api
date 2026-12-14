import type { FitAttempt, HighScoreBest, LevelAttempt, SortAttempt } from './progress.js';

/** One result of a variant: the record of a variant without levels, or the best attempt of a level. */
export type VariantResult = HighScoreBest | LevelAttempt;

/** The columns of `best_attempts` that a result fills (ARQ-04-API §2); the ones it does not name stay empty. */
export interface BestAttemptColumns {
  readonly stars?: number;
  readonly timeMs?: number;
  readonly moves?: number;
  readonly score?: number;
}

/**
 * What the progress of one variant does differently from the others (Strategy, OCP; api #93). The consolidator,
 * the plausibility policy and the sync ask the strategy of the `gameId` and never ask which variant it is, so a
 * new variant is one more strategy in `ProgressVariantRegistry` and no use case changes (D-261).
 */
export interface IProgressVariantStrategy {
  /**
   * Whether a level of topology `any` of this variant may be sent in the section of any topology (RN-COM-75). It
   * is a trait of the variant in each module, so `progress` does not import `levels` or `leaderboard` (D-260).
   */
  readonly acceptsAnyTopology: boolean;

  /**
   * The criteria that order two results of the variant, the most important first: the smaller key is the better
   * result (RN-COM-101 to 103). A tie in every criterion is broken by the consolidator with the instant (RN-COM-105).
   */
  sortKey(result: VariantResult): number[];

  /** Whether the values of a result can happen in the variant (RN-COM-108). The date is checked by the policy. */
  isPlausible(result: VariantResult): boolean;

  /** The columns of `best_attempts` of a result of the variant (ARQ-04-API §2). */
  toBestAttemptColumns(result: VariantResult): BestAttemptColumns;
}

/** Maximum signed 32-bit integer representable in PostgreSQL `integer` columns. */
export const MAX_INT32 = 2_147_483_647;

/** A whole number within `[min, max]`. */
function intInRange(value: unknown, min: number, max: number): boolean {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

/** A score is a whole number from 0 to the cap of its variant (RN-COM-108), bounded by int32. */
function scoreIsPlausible(score: unknown, cap: number): boolean {
  return intInRange(score, 0, Math.min(cap, MAX_INT32));
}

/**
 * The variants whose progress is a record per topology (Hexa Lines and Hexa Merge, D-45): the higher score is the
 * better one (RN-COM-101), and it must not pass the cap of the variant.
 */
export class HighScoreVariantStrategy implements IProgressVariantStrategy {
  readonly acceptsAnyTopology = false;

  constructor(private readonly scoreCap: number) {}

  sortKey(result: VariantResult): number[] {
    return [-(result as HighScoreBest).score]; // score desc
  }

  isPlausible(result: VariantResult): boolean {
    return scoreIsPlausible((result as Partial<HighScoreBest>).score, this.scoreCap);
  }

  toBestAttemptColumns(result: VariantResult): BestAttemptColumns {
    return { score: (result as HighScoreBest).score };
  }
}

/**
 * Hexa Fit: levels with stars, time and moves (RN-COM-102). The better attempt has more stars, then less time,
 * then fewer moves; a completed level has from 1 to 3 stars (D-10). It has no score, so it has no cap.
 */
export class FitVariantStrategy implements IProgressVariantStrategy {
  readonly acceptsAnyTopology = false;

  sortKey(result: VariantResult): number[] {
    const fit = result as FitAttempt;
    return [-fit.stars, fit.timeMs, fit.moves]; // stars desc, time asc, moves asc
  }

  isPlausible(result: VariantResult): boolean {
    const fit = result as Partial<FitAttempt>;
    return (
      intInRange(fit.stars, 1, 3) &&
      intInRange(fit.timeMs, 0, MAX_INT32) &&
      intInRange(fit.moves, 0, MAX_INT32)
    );
  }

  toBestAttemptColumns(result: VariantResult): BestAttemptColumns {
    const fit = result as FitAttempt;
    return { stars: fit.stars, timeMs: fit.timeMs, moves: fit.moves };
  }
}

/**
 * Hexa Sort: levels with moves and score (RN-COM-103, D-04). The better attempt has fewer moves, then the higher
 * score; the score must not pass the cap of the variant. A level of topology `any` is played with any topology
 * (RN-COM-75).
 */
export class SortVariantStrategy implements IProgressVariantStrategy {
  readonly acceptsAnyTopology = true;

  constructor(private readonly scoreCap: number) {}

  sortKey(result: VariantResult): number[] {
    const sort = result as SortAttempt;
    return [sort.moves, -sort.score]; // moves asc, score desc
  }

  isPlausible(result: VariantResult): boolean {
    const sort = result as Partial<SortAttempt>;
    return intInRange(sort.moves, 1, MAX_INT32) && scoreIsPlausible(sort.score, this.scoreCap);
  }

  toBestAttemptColumns(result: VariantResult): BestAttemptColumns {
    const sort = result as SortAttempt;
    return { moves: sort.moves, score: sort.score };
  }
}
