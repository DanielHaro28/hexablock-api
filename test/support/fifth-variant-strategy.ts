import type { GameId, SortAttempt } from '../../src/modules/progress/domain/progress.js';
import type {
  BestAttemptColumns,
  IProgressVariantStrategy,
  VariantResult,
} from '../../src/modules/progress/domain/progress-variant-strategy.js';

/**
 * A variant that the suite does not have, to show that `progress` takes a new one without changing its code
 * (api #93, D-261). `GameId` is a closed union, so a real fifth variant would be one more line in `GAME_IDS`; the
 * test stands in for that line with a cast.
 */
export const FIFTH_GAME_ID = 'hexa-fifth' as GameId;

/** The highest score that the fifth variant accepts. */
export const FIFTH_SCORE_CAP = 50;

/**
 * Hand-written strategy of the fifth variant (D-56). Its levels have the shape of a Hexa Sort attempt but a rule
 * of its own, different from every strategy of the suite, so a test can see which one was used: only the score
 * orders two attempts (the moves do not count), the score must not pass `FIFTH_SCORE_CAP`, a level of topology
 * `any` fits every section, and its best attempt fills only the `score` column.
 */
export class FifthVariantStrategy implements IProgressVariantStrategy {
  readonly acceptsAnyTopology = true;

  sortKey(result: VariantResult): number[] {
    return [-(result as SortAttempt).score];
  }

  isPlausible(result: VariantResult): boolean {
    const score = (result as SortAttempt).score;
    return Number.isInteger(score) && score >= 0 && score <= FIFTH_SCORE_CAP;
  }

  toBestAttemptColumns(result: VariantResult): BestAttemptColumns {
    return { score: (result as SortAttempt).score };
  }
}
