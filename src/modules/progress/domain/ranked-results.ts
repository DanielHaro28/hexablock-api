import type { DomainIssue, FieldError } from '../../../common/domain/domain-error.js';
import type { IProgressVariantStrategy } from './progress-variant-strategy.js';
import { compareResults } from './result-comparison.js';
import type {
  HighScoreSection,
  LevelsSection,
  RankedLevels,
  RankedRecord,
  Section,
} from './progress.js';

/** A value as text with its keys in order, so two equal values give the same text whatever their key order. */
function canonicalText(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalText).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalText(item)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * The results without powers of a section (RN-COM-116, D-265). Each section keeps them apart from its results; the
 * contract lets a section leave them out when they are the same as its results (`ranked` of progress.schema.json).
 * That is also how the progress of an app without powers reads: before powers every result was without them, so an
 * old app keeps syncing and its results keep counting for the ranking (RN-COM-100).
 */
export const RankedResults = {
  /** The record without powers of a section: its `ranked`, or its record when it has none. */
  ofRecord(section: HighScoreSection): RankedRecord {
    return section.ranked ?? { best: section.best };
  },

  /** The best attempts without powers of a section: its `ranked`, or its best attempts when it has none. */
  ofLevels(section: LevelsSection): RankedLevels {
    return section.ranked ?? { levels: section.levels };
  },

  /** The same section, without `ranked` when it says the same as the results (the form the server stores). */
  canonical<T extends Section>(section: T): T {
    if (section.ranked === undefined) return section;
    const { ranked, ...results } = section;
    const same =
      section.kind === 'highScore'
        ? canonicalText(ranked) === canonicalText({ best: section.best })
        : canonicalText(ranked) === canonicalText({ levels: section.levels });
    return (same ? results : section) as T;
  },

  /**
   * Validates that no result without powers is strictly better than the general result of its section or level
   * (RN-COM-83, 100, 116). Assumes every level in `ranked` exists in `levels` (`levelsNotCompleted`).
   */
  inconsistentResults(
    variant: IProgressVariantStrategy,
    sections: Readonly<Record<string, Section>>,
  ): FieldError[] {
    const errors: FieldError[] = [];
    for (const [topology, section] of Object.entries(sections)) {
      if (section.kind === 'highScore') {
        const rankedBest = section.ranked?.best;
        if (rankedBest !== undefined && compareResults(variant, rankedBest, section.best) < 0) {
          errors.push({ pointer: `/sections/${topology}/ranked/best`, code: 'rn-com-116' });
        }
        continue;
      }
      if (section.ranked === undefined) continue;
      for (const [levelId, rankedAttempt] of Object.entries(section.ranked.levels)) {
        const generalAttempt = Object.hasOwn(section.levels, levelId)
          ? section.levels[levelId]
          : undefined;
        if (
          generalAttempt !== undefined &&
          compareResults(variant, rankedAttempt, generalAttempt) < 0
        ) {
          errors.push({
            pointer: `/sections/${topology}/ranked/levels/${levelId}`,
            code: 'rn-com-116',
          });
        }
      }
    }
    return errors;
  },

  /**
   * The levels with a best attempt without powers that are not completed in their section: a result without powers
   * is a result, so its level is completed (RN-COM-116). One error per level, pointing at it in the body.
   */
  levelsNotCompleted(sections: Readonly<Record<string, Section>>): DomainIssue[] {
    const issues: DomainIssue[] = [];
    for (const [topology, section] of Object.entries(sections)) {
      if (section.kind !== 'levels' || section.ranked === undefined) continue;
      for (const levelId of Object.keys(section.ranked.levels)) {
        if (!Object.hasOwn(section.levels, levelId)) {
          issues.push({
            path: ['sections', topology, 'ranked', 'levels', levelId],
            code: 'rn-com-116',
          });
        }
      }
    }
    return issues;
  },
} as const;
