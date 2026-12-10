import type { GameProgress, LevelAttempt, Section } from './progress.js';
import type { ProgressVariantRegistry } from './progress-variant-registry.js';
import type { IProgressVariantStrategy, VariantResult } from './progress-variant-strategy.js';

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

function consolidateSections(variant: IProgressVariantStrategy, a: Section, b: Section): Section {
  if (a.kind === 'highScore' && b.kind === 'highScore') {
    return { kind: 'highScore', best: better(variant, a.best, b.best) };
  }
  if (a.kind === 'levels' && b.kind === 'levels') {
    const levels: Record<string, LevelAttempt> = {};
    for (const id of [...new Set([...Object.keys(a.levels), ...Object.keys(b.levels)])].sort()) {
      const left = a.levels[id];
      const right = b.levels[id];
      levels[id] =
        left === undefined || right === undefined
          ? structuredClone((left ?? right) as LevelAttempt)
          : better(variant, left, right);
    }
    return { kind: 'levels', levels };
  }
  throw new Error('The sections of one topology have different shapes');
}

/**
 * Consolidation of the progress (RN-COM-83, 84; D-49; the reference is `check_contracts.py`, ARQ-S-03): the
 * levels completed are the union, the record is the maximum, and the best attempt of each level is the better of
 * the two according to the criterion of the variant, taken whole. The criterion is the strategy of the variant in
 * the registry, so the consolidator does not know which variants exist (api #93). It only improves, it does not
 * depend on the order of the arguments, and combining the same progress again changes nothing, so it is safe to
 * send only what changed and to retry. It never changes its arguments and does not share objects with them.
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
          ? structuredClone((left ?? right) as Section)
          : consolidateSections(variant, left, right);
    }
    return { gameId: a.gameId, sections };
  }
}
