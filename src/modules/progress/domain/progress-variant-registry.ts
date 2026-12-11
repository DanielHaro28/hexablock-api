import type { GameId } from './progress.js';
import {
  FitVariantStrategy,
  HighScoreVariantStrategy,
  type IProgressVariantStrategy,
  SortVariantStrategy,
} from './progress-variant-strategy.js';

/** The strategy of every variant, by `gameId`. The type asks for one per `GameId` (D-261). */
export type ProgressVariantStrategies = Readonly<Record<GameId, IProgressVariantStrategy>>;

/** The variants whose results have a score, and so a cap (RN-COM-108). Hexa Fit is stars, time and moves. */
export type ScoredGameId = Exclude<GameId, 'hexa-fit'>;

/** The highest score that each variant with a score accepts (RN-COM-108). */
export type ScoreCaps = Readonly<Record<ScoredGameId, number>>;

/**
 * Default values of the caps, used when `SCORE_CAP_HEXA_LINES`, `SCORE_CAP_HEXA_MERGE` or `SCORE_CAP_HEXA_SORT`
 * is not set (`AppConfig`). The documents say "a cap per variant (configurable)" without giving numbers, so these
 * are generous on purpose (the server is not an anti-cheat, SEC-API-06): they only stop absurd values that would
 * put a cheater at the top of a ranking. The team can set what the variants really reach without a release.
 */
export const DEFAULT_SCORE_CAPS: ScoreCaps = {
  'hexa-lines': 1_000_000,
  'hexa-merge': 10_000_000,
  'hexa-sort': 1_000_000,
};

/**
 * The strategy of each variant of the suite (RN-COM-101 to 103). This is the only place of `progress` that names
 * the variants: `satisfies` makes the compiler ask for a strategy when `GameId` gets a new one (D-261).
 */
export function progressVariantStrategies(
  caps: ScoreCaps = DEFAULT_SCORE_CAPS,
): ProgressVariantStrategies {
  return {
    'hexa-lines': new HighScoreVariantStrategy(caps['hexa-lines']),
    'hexa-merge': new HighScoreVariantStrategy(caps['hexa-merge']),
    'hexa-fit': new FitVariantStrategy(),
    'hexa-sort': new SortVariantStrategy(caps['hexa-sort']),
  } satisfies Record<GameId, IProgressVariantStrategy>;
}

/**
 * The strategies of the progress by `gameId` (Registry, OCP; api #93). `ProgressConsolidator`,
 * `PlausibilityPolicy` and `SyncProgressUseCase` ask it for the strategy of a variant instead of branching on the
 * `gameId`, so a new variant is one more entry and none of them changes.
 */
export class ProgressVariantRegistry {
  constructor(private readonly strategies: ProgressVariantStrategies) {}

  /** The registry of the four variants, with the caps of the variants that have a score. */
  static withCaps(caps: ScoreCaps = DEFAULT_SCORE_CAPS): ProgressVariantRegistry {
    return new ProgressVariantRegistry(progressVariantStrategies(caps));
  }

  /** The strategy of `gameId`. A `gameId` without one is a programming error: the routes only accept `GAME_IDS`. */
  for(gameId: GameId): IProgressVariantStrategy {
    const strategy = this.strategies[gameId] as IProgressVariantStrategy | undefined;
    if (strategy === undefined) throw new Error(`The variant ${gameId} has no progress strategy`);
    return strategy;
  }
}
