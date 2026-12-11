import { describe, expect, it } from '@jest/globals';
import { ValidationError } from '../../../../src/common/domain/domain-error.js';
import {
  EndlessRanking,
  FitLevelRanking,
  LevelsGlobalRanking,
  SortLevelRanking,
} from '../../../../src/modules/leaderboard/domain/ranking-policies.js';
import {
  RankingPolicyRegistry,
  rankingVariantStrategies,
  type RankingVariantStrategies,
} from '../../../../src/modules/leaderboard/domain/ranking-policy-registry.js';
import { GAME_IDS, type GameId } from '../../../../src/modules/progress/domain/progress.js';
import {
  FIFTH_GAME_ID,
  FifthLevelRanking,
  fifthVariantRanking,
} from '../../../support/fifth-variant-ranking.js';

/** The registry of the suite plus the synthetic fifth variant, built as a new variant would be registered. */
const withAFifthVariant = () =>
  new RankingPolicyRegistry({
    ...rankingVariantStrategies(),
    [FIFTH_GAME_ID]: fifthVariantRanking(),
  });

/** The error of asking `gameId` for a level, or `undefined` when it does not fail. */
function errorOfALevelIn(gameId: GameId): unknown {
  try {
    RankingPolicyRegistry.ofTheSuite().policyFor(gameId, 'fit-hex-001');
  } catch (caught) {
    return caught;
  }
  return undefined;
}

describe('D-261 · RankingPolicyRegistry', () => {
  it('should_have_a_global_policy_for_every_game_id_when_it_is_the_registry_of_the_suite', () => {
    // Arrange
    const registry = RankingPolicyRegistry.ofTheSuite();

    // Act
    const globals = GAME_IDS.map((gameId) => registry.for(gameId).global);

    // Assert
    for (const global of globals) expect(global).toBeDefined();
  });

  it('should_have_a_level_policy_only_for_hexa_fit_and_hexa_sort_when_it_is_the_registry_of_the_suite', () => {
    // Arrange
    const registry = RankingPolicyRegistry.ofTheSuite();

    // Act
    const withLevels = GAME_IDS.filter((gameId) => registry.for(gameId).level !== undefined);

    // Assert
    expect([...withLevels].sort()).toEqual(['hexa-fit', 'hexa-sort']);
  });

  it('should_accept_a_level_of_topology_any_only_in_hexa_sort_when_it_is_the_registry_of_the_suite (RN-COM-75, D-260)', () => {
    // Arrange
    const registry = RankingPolicyRegistry.ofTheSuite();

    // Act
    const acceptingAny = GAME_IDS.filter((gameId) => registry.for(gameId).acceptsAnyTopology);

    // Assert
    expect(acceptingAny).toEqual(['hexa-sort']);
  });

  it('should_fail_when_the_variant_has_no_strategy', () => {
    // Arrange: only reachable by going around the types
    const registry = new RankingPolicyRegistry({} as RankingVariantStrategies);

    // Act + Assert
    expect(() => registry.for('hexa-lines')).toThrow('hexa-lines');
  });

  it('should_not_compile_when_a_variant_has_no_strategy', () => {
    // Arrange + Act: `tsc` fails if this line compiles, so a new `GameId` cannot be left without a strategy
    // @ts-expect-error a registry needs a strategy for every GameId (D-261)
    const incomplete: RankingVariantStrategies = {
      'hexa-fit': { global: new LevelsGlobalRanking(true), acceptsAnyTopology: false },
    };

    // Assert
    expect(incomplete).toBeDefined();
  });
});

describe('RN-COM-100 · RankingPolicyRegistry chooses the ranking of a request', () => {
  it.each([
    ['hexa-lines', null, 'highScore', EndlessRanking],
    ['hexa-merge', null, 'highScore', EndlessRanking],
    ['hexa-fit', 'fit-hex-001', 'fitLevel', FitLevelRanking],
    ['hexa-sort', 'sort-hex-001', 'sortLevel', SortLevelRanking],
    ['hexa-fit', null, 'levelsGlobal', LevelsGlobalRanking],
    ['hexa-sort', null, 'levelsGlobal', LevelsGlobalRanking],
  ] as const)('should_choose_%s_with_level_%s_as_%s', (gameId, levelId, kind, type) => {
    // Act
    const policy = RankingPolicyRegistry.ofTheSuite().policyFor(gameId, levelId);

    // Assert
    expect(policy).toBeInstanceOf(type);
    expect(policy.kind).toBe(kind);
  });

  it('should_show_the_total_stars_only_when_the_global_ranking_is_of_hexa_fit', () => {
    // Arrange
    const registry = RankingPolicyRegistry.ofTheSuite();

    // Act
    const fit = registry.policyFor('hexa-fit', null);
    const sort = registry.policyFor('hexa-sort', null);

    // Assert
    expect(fit.fields).toEqual(['completedLevels', 'totalStars']);
    expect(sort.fields).toEqual(['completedLevels']);
  });

  it.each(['hexa-lines', 'hexa-merge'] as const)(
    'should_reject_the_request_when_%s_is_asked_for_a_level',
    (gameId) => {
      // Act
      const error = errorOfALevelIn(gameId);

      // Assert: a variant without levels has no ranking by level
      expect(error).toBeInstanceOf(ValidationError);
    },
  );

  it.each(['hexa-lines', 'hexa-merge'] as const)(
    'should_point_to_the_level_id_when_%s_is_asked_for_a_level',
    (gameId) => {
      // Act
      const error = errorOfALevelIn(gameId);

      // Assert
      expect((error as ValidationError).errors).toEqual([
        { pointer: '/levelId', code: 'not-allowed' },
      ]);
    },
  );
});

describe('D-261 · a fifth variant is registered without changing the code (api #93)', () => {
  it('should_choose_the_level_policy_of_the_new_variant_when_one_of_its_levels_is_asked', () => {
    // Act
    const policy = withAFifthVariant().policyFor(FIFTH_GAME_ID, 'fifth-any-001');

    // Assert
    expect(policy).toBeInstanceOf(FifthLevelRanking);
  });

  it('should_choose_the_global_policy_of_the_new_variant_when_no_level_is_asked', () => {
    // Act
    const policy = withAFifthVariant().policyFor(FIFTH_GAME_ID, null);

    // Assert
    expect(policy.kind).toBe('levelsGlobal');
    expect(policy.fields).toEqual(['completedLevels']);
  });

  it('should_keep_the_variants_of_the_suite_when_a_new_one_is_registered', () => {
    // Act
    const policy = withAFifthVariant().policyFor('hexa-sort', 'sort-hex-001');

    // Assert
    expect(policy).toBeInstanceOf(SortLevelRanking);
  });
});
