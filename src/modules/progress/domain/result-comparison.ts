import type { IProgressVariantStrategy, VariantResult } from './progress-variant-strategy.js';

/**
 * The key that orders two results of a variant: the smaller key is the better result. The criteria come from the
 * strategy of the variant, and they are the criterion of the ranking too (RN-COM-101 to 103); the last element is
 * the instant, so a tie goes to the earliest (RN-COM-105).
 */
function sortKey(variant: IProgressVariantStrategy, result: VariantResult): number[] {
  const instant = Date.parse(result.achievedAt);
  return [...variant.sortKey(result), Number.isNaN(instant) ? 0 : instant];
}

function compareKeys(a: readonly number[], b: readonly number[]): number {
  for (let index = 0; index < a.length; index++) {
    const difference = (a[index] as number) - (b[index] as number);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * Compares two results of a variant using its ranking criteria and achievedAt instant tie-breaker (RN-COM-83, 84, 105).
 * Returns < 0 when `a` is strictly better than `b`, > 0 when `b` is strictly better, and 0 when the criteria and instant match.
 */
export function compareResults(
  variant: IProgressVariantStrategy,
  a: VariantResult,
  b: VariantResult,
): number {
  return compareKeys(sortKey(variant, a), sortKey(variant, b));
}

/**
 * The better of two results, taken as a whole (RN-COM-83). When they are equal in every criterion and instant, the one
 * with the smaller date text wins, so the answer does not depend on the order of the arguments (RN-COM-84).
 */
export function betterResult<T extends VariantResult>(
  variant: IProgressVariantStrategy,
  a: T,
  b: T,
): T {
  const order = compareResults(variant, a, b);
  if (order !== 0) return structuredClone(order < 0 ? a : b);
  return structuredClone(a.achievedAt <= b.achievedAt ? a : b);
}
