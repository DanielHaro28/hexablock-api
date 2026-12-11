import type { GameId, Section } from './progress.js';
import type { ProgressVariantRegistry } from './progress-variant-registry.js';
import type { VariantResult } from './progress-variant-strategy.js';

/** Clocks of phones are never exact: a result up to this much in the future is accepted (ARQ-04-API §3). */
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

/**
 * Plausibility of the results that arrive in a sync (RN-COM-108, SEC-API-06, ARQ-S-02): the server does not play
 * the game, it only discards what cannot happen. Every result needs a date that is not in the future (with a
 * tolerance of 5 minutes), and values that the strategy of its variant accepts: stars from 1 to 3, or a score
 * from 0 to the cap of the variant. That a level exists is checked against the catalog by the use case. It is
 * not a full anti-cheat, and that is accepted.
 */
export class PlausibilityPolicy {
  constructor(private readonly variants: ProgressVariantRegistry) {}

  /**
   * True when every result of every section is plausible, the ones without powers too (RN-COM-116); one that is not
   * rejects the whole update.
   */
  isPlausible(gameId: GameId, sections: Readonly<Record<string, Section>>, now: Date): boolean {
    const variant = this.variants.for(gameId);
    const latest = now.getTime() + FUTURE_TOLERANCE_MS;
    return Object.values(sections)
      .flatMap(resultsOf)
      .every((result) => dateIsPlausible(result, latest) && variant.isPlausible(result));
  }
}

function dateIsPlausible(result: VariantResult, latest: number): boolean {
  const instant = Date.parse(result.achievedAt);
  return !Number.isNaN(instant) && instant <= latest;
}

/** Every result of a section: its record or best attempts, and the ones without powers it sends apart. */
function resultsOf(section: Section): VariantResult[] {
  if (section.kind === 'highScore') {
    const rankedBest = section.ranked?.best;
    return rankedBest === undefined ? [section.best] : [section.best, rankedBest];
  }
  return [...Object.values(section.levels), ...Object.values(section.ranked?.levels ?? {})];
}
