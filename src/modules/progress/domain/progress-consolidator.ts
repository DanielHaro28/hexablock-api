import type { GameProgress, LevelAttempt, Section } from './progress.js';
import type { ProgressVariantRegistry } from './progress-variant-registry.js';
import type { IProgressVariantStrategy, VariantResult } from './progress-variant-strategy.js';
import { RankedResults } from './ranked-results.js';

/**
 * The key that orders two results of a variant: the smaller key is the better result. The criteria come from the
 * strategy of the variant, and they are the criterion of the ranking too (RN-COM-101 to 103); the last element is
 * the instant, so a tie goes to the earliest (RN-COM-105).
 */
function sortKey(variant: IProgressVariantStrategy, result: VariantResult): number[] {
  return [...variant.sortKey(result), Date.parse(result.achievedAt)];
}

function compareKeys(a: readonly number[], b: readonly number[]): number {
  for (let index = 0; index < a.length; index++) {
    const difference = (a[index] as number) - (b[index] as number);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * The better of two results, taken as a whole (RN-COM-83). When they are equal in every criterion the one with
 * the smaller date text wins, so the answer does not depend on the order of the arguments (RN-COM-84).
 */
function better<T extends VariantResult>(variant: IProgressVariantStrategy, a: T, b: T): T {
  const order = compareKeys(sortKey(variant, a), sortKey(variant, b));
  if (order !== 0) return structuredClone(order < 0 ? a : b);
  return structuredClone(a.achievedAt <= b.achievedAt ? a : b);
}

/** The better of two optional results; a missing one loses to any other. */
function betterOf<T extends VariantResult>(
  variant: IProgressVariantStrategy,
  a: T | undefined,
  b: T | undefined,
): T | undefined {
  return a === undefined || b === undefined ? structuredClone(a ?? b) : better(variant, a, b);
}

/** The levels of both: the union, and in a level of both the better attempt (RN-COM-83). */
function mergeLevels(
  variant: IProgressVariantStrategy,
  a: Readonly<Record<string, LevelAttempt>>,
  b: Readonly<Record<string, LevelAttempt>>,
): Record<string, LevelAttempt> {
  const levels: Record<string, LevelAttempt> = {};
  for (const id of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    levels[id] = betterOf(variant, a[id], b[id]) as LevelAttempt;
  }
  return levels;
}

/**
 * Two sections of one topology. The results and the results without powers are combined apart, each with the same
 * rule (RN-COM-116), and `ranked` is left out when it is the same as the results (RankedResults.canonical).
 */
function consolidateSections(variant: IProgressVariantStrategy, a: Section, b: Section): Section {
  if (a.kind === 'highScore' && b.kind === 'highScore') {
    const rankedBest = betterOf(
      variant,
      RankedResults.ofRecord(a).best,
      RankedResults.ofRecord(b).best,
    );
    return RankedResults.canonical({
      kind: 'highScore',
      best: better(variant, a.best, b.best),
      ranked: rankedBest === undefined ? {} : { best: rankedBest },
    });
  }
  if (a.kind === 'levels' && b.kind === 'levels') {
    return RankedResults.canonical({
      kind: 'levels',
      levels: mergeLevels(variant, a.levels, b.levels),
      ranked: {
        levels: mergeLevels(
          variant,
          RankedResults.ofLevels(a).levels,
          RankedResults.ofLevels(b).levels,
        ),
      },
    });
  }
  throw new Error('The sections of one topology have different shapes');
}

/**
 * Consolidation of the progress (RN-COM-83, 84; D-49; the reference is `check_contracts.py`, ARQ-S-03): the
 * levels completed are the union, the record is the maximum, and the best attempt of each level is the better of
 * the two according to the criterion of the variant, taken whole. The criterion is the strategy of the variant in
 * the registry, so the consolidator does not know which variants exist (api #93). The results without powers are
 * combined apart with the same rule (RN-COM-116). It only improves, it does not depend on the order of the
 * arguments, and combining the same progress again changes nothing, so it is safe to send only what changed and to
 * retry. It never changes its arguments and does not share objects with them.
 */
export class ProgressConsolidator {
  constructor(private readonly variants: ProgressVariantRegistry) {}

  consolidate(a: GameProgress, b: GameProgress): GameProgress {
    if (a.gameId !== b.gameId) throw new Error('Progress of different variants cannot be combined');

    const variant = this.variants.for(a.gameId);
    const sections: Record<string, Section> = {};
    for (const topology of [
      ...new Set([...Object.keys(a.sections), ...Object.keys(b.sections)]),
    ].sort()) {
      const left = a.sections[topology];
      const right = b.sections[topology];
      sections[topology] =
        left === undefined || right === undefined
          ? RankedResults.canonical(structuredClone((left ?? right) as Section))
          : consolidateSections(variant, left, right);
    }
    return { gameId: a.gameId, sections };
  }
}
