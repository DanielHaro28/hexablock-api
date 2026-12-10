import type { LevelGameId } from './level-topologies.js';
import {
  FitLevelVariantStrategy,
  type ILevelVariantStrategy,
  SortLevelVariantStrategy,
} from './level-variant-strategy.js';

/** The level strategy of every variant with levels, by `gameId`. The type asks for one per `LevelGameId` (D-261). */
export type LevelVariantStrategies = Readonly<Record<LevelGameId, ILevelVariantStrategy>>;

/**
 * The level strategy of each variant of the suite that is played by levels (RN-HF-12, RN-HS-12, RN-COM-75). This
 * is the only place of `levels` that names the variants: `satisfies` makes the compiler ask for a strategy when
 * `LEVEL_GAME_IDS` gets a new one (D-261). The strategies keep no state.
 */
export function levelVariantStrategies(): LevelVariantStrategies {
  return {
    'hexa-fit': new FitLevelVariantStrategy(),
    'hexa-sort': new SortLevelVariantStrategy(),
  } satisfies Record<LevelGameId, ILevelVariantStrategy>;
}

/**
 * The level strategies by `gameId` (Registry, OCP; api #93). `LevelValidator` and `ListLevelsUseCase` (through
 * `topologiesToDeliver`) ask it for the strategy of a variant instead of branching on the `gameId`, so a new
 * variant with levels is one more entry and none of them changes.
 */
export class LevelVariantRegistry {
  constructor(private readonly strategies: LevelVariantStrategies) {}

  /** The registry of the two variants of the suite that have levels. */
  static ofTheSuite(): LevelVariantRegistry {
    return new LevelVariantRegistry(levelVariantStrategies());
  }

  /**
   * The strategy of `gameId`. A `gameId` without one is a programming error: the route and the schema only accept
   * `LEVEL_GAME_IDS`.
   */
  for(gameId: LevelGameId): ILevelVariantStrategy {
    const strategy = this.strategies[gameId] as ILevelVariantStrategy | undefined;
    if (strategy === undefined) throw new Error(`The variant ${gameId} has no level strategy`);
    return strategy;
  }
}
