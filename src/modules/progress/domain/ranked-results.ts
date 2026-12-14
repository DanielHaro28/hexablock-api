import type { DomainIssue } from '../../../common/domain/domain-error.js';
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
   * The levels with a best attempt without powers that are not completed in their section: a result without powers
   * is a result, so its level is completed (RN-COM-116). One error per level, pointing at it in the body.
   */
  levelsNotCompleted(sections: Readonly<Record<string, Section>>): DomainIssue[] {
    const issues: DomainIssue[] = [];
    for (const [topology, section] of Object.entries(sections)) {
      if (section.kind !== 'levels' || section.ranked === undefined) continue;
      for (const levelId of Object.keys(section.ranked.levels)) {
        if (section.levels[levelId] === undefined) {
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
