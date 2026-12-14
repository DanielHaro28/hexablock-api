import type { GameId } from '../../progress/domain/progress.js';
import {
  EndlessRanking,
  FitLevelRanking,
  type IRankingPolicy,
  LevelsGlobalRanking,
  SortLevelRanking,
} from './ranking-policies.js';

/**
 * What the ranking of one variant does differently from the others (Strategy, OCP; api #93): the policy of its
 * ranking without a level, the policy of the ranking of one of its levels, and whether one of its levels may be
 * of topology `any`. The use cases ask the strategy of the `gameId` and never ask which variant it is, so a new
 * variant is one more entry in `RankingPolicyRegistry` and no use case changes (D-261).
 */
export interface IRankingVariantStrategy {
  /** The ranking of the variant and a topology, without a level: the record, or the global one (RN-COM-104). */
  readonly global: IRankingPolicy;

  /** The ranking of one level of the variant (RN-COM-102, 103). A variant without levels has none. */
  readonly level?: IRankingPolicy;

  /**
   * Whether a level of topology `any` of this variant has a ranking in every topology (RN-COM-75). It is a trait
   * of the variant in each module, so `leaderboard` does not import `progress` or `levels` strategies (D-260).
   */
  readonly acceptsAnyTopology: boolean;
}

/** The ranking strategy of every variant, by `gameId`. The type asks for one per `GameId` (D-261). */
export type RankingVariantStrategies = Readonly<Record<GameId, IRankingVariantStrategy>>;

/**
 * The ranking strategy of each variant of the suite (RN-COM-100 to 104). This is the only place of `leaderboard`
 * that names the variants: `satisfies` makes the compiler ask for a strategy when `GameId` gets a new one (D-261).
 * The policies keep no state, so the variants share them.
 */
export function rankingVariantStrategies(): RankingVariantStrategies {
  const records: IRankingVariantStrategy = {
    global: new EndlessRanking(),
    acceptsAnyTopology: false,
  };
  return {
    'hexa-lines': records,
    'hexa-merge': records,
    'hexa-fit': {
      global: new LevelsGlobalRanking(true),
      level: new FitLevelRanking(),
      acceptsAnyTopology: false,
    },
    'hexa-sort': {
      global: new LevelsGlobalRanking(false),
      level: new SortLevelRanking(),
      acceptsAnyTopology: true,
    },
  } satisfies Record<GameId, IRankingVariantStrategy>;
}

/**
 * The ranking strategies by `gameId` (Registry, OCP; api #93). It replaces the Factory Method that branched on the
 * variant: `GetLeaderboardUseCase` and `GetLeaderboardPageUseCase` ask it for the policy of a request and for the
 * traits of a variant, so a new variant is one more entry and none of them changes.
 */
/** Raised by the domain when a level ranking is requested for a variant without levels. */
export class LevelRankingNotAllowedError extends Error {
  constructor(gameId: GameId) {
    super(`The variant ${gameId} has no ranking by level`);
    this.name = 'LevelRankingNotAllowedError';
  }
}

export class RankingPolicyRegistry {
  constructor(private readonly strategies: RankingVariantStrategies) {}

  /** The registry of the four variants of the suite. */
  static ofTheSuite(): RankingPolicyRegistry {
    return new RankingPolicyRegistry(rankingVariantStrategies());
  }

  /** The strategy of `gameId`. A `gameId` without one is a programming error: the routes only accept `GAME_IDS`. */
  for(gameId: GameId): IRankingVariantStrategy {
    const strategy = this.strategies[gameId] as IRankingVariantStrategy | undefined;
    if (strategy === undefined) throw new Error(`The variant ${gameId} has no ranking strategy`);
    return strategy;
  }

  /**
   * The ranking of a request (RN-COM-100): the one of the level when a level is asked for, and the global one when
   * it is not. A variant without a ranking by level answers 400 when a level is asked for.
   */
  policyFor(gameId: GameId, levelId: string | null): IRankingPolicy {
    const variant = this.for(gameId);
    if (levelId === null) return variant.global;
    if (variant.level === undefined) {
      throw new LevelRankingNotAllowedError(gameId);
    }
    return variant.level;
  }
}
