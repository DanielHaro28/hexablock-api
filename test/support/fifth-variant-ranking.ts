import {
  CriteriaRanking,
  LevelsGlobalRanking,
} from '../../src/modules/leaderboard/domain/ranking-policies.js';
import type { IRankingVariantStrategy } from '../../src/modules/leaderboard/domain/ranking-policy-registry.js';

export { FIFTH_GAME_ID } from './fifth-variant-strategy.js';

/**
 * The ranking of a level of the synthetic fifth variant (api #93, D-261). Its levels have the shape of a Hexa Sort
 * attempt but a rule of its own, different from every policy of the suite, so a test can see which one was used:
 * only the score orders two players (the moves do not count), and an entry shows only the score.
 */
export class FifthLevelRanking extends CriteriaRanking {
  readonly kind = 'sortLevel';
  readonly criteria = [{ field: 'score', direction: 'desc' }] as const;
}

/**
 * Hand-written ranking strategy of the fifth variant (D-56): a global ranking by completed levels without stars,
 * `FifthLevelRanking` for one level, and a level of topology `any` ranked in every topology, like the progress
 * strategy of the same variant (`FifthVariantStrategy`).
 */
export function fifthVariantRanking(): IRankingVariantStrategy {
  return {
    global: new LevelsGlobalRanking(false),
    level: new FifthLevelRanking(),
    acceptsAnyTopology: true,
  };
}
