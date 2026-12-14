import { describe, expect, it } from '@jest/globals';
import {
  LEVEL_GAME_IDS,
  type LevelGameId,
  topologiesToDeliver,
} from '../../../../src/modules/levels/domain/level-topologies.js';
import {
  LevelVariantRegistry,
  levelVariantStrategies,
  type LevelVariantStrategies,
} from '../../../../src/modules/levels/domain/level-variant-registry.js';
import {
  FitLevelVariantStrategy,
  SortLevelVariantStrategy,
} from '../../../../src/modules/levels/domain/level-variant-strategy.js';
import {
  FIFTH_LEVEL_GAME_ID,
  FIFTH_MAX_GOAL,
  FifthLevelVariantStrategy,
} from '../../../support/fifth-variant-level.js';
import { LevelValidationTestApi } from '../../../support/api/level-validation.test-api.js';
import { LevelMother } from '../../../support/mothers/level.mother.js';

/** The registry of the suite plus the synthetic fifth variant, built as a new variant would be registered. */
const withAFifthVariant = () =>
  new LevelVariantRegistry({
    ...levelVariantStrategies(),
    [FIFTH_LEVEL_GAME_ID]: new FifthLevelVariantStrategy(),
  });

describe('D-261 · LevelVariantRegistry', () => {
  it.each<[LevelGameId, abstract new (...args: never[]) => object]>([
    ['hexa-fit', FitLevelVariantStrategy],
    ['hexa-sort', SortLevelVariantStrategy],
  ])('should_give_the_strategy_of_the_variant_when_it_is_asked_for_%s', (gameId, type) => {
    // Act
    const strategy = LevelVariantRegistry.ofTheSuite().for(gameId);

    // Assert
    expect(strategy).toBeInstanceOf(type);
  });

  it('should_have_a_strategy_for_every_level_game_id_when_it_is_the_registry_of_the_suite', () => {
    // Arrange
    const registry = LevelVariantRegistry.ofTheSuite();

    // Act + Assert
    for (const gameId of LEVEL_GAME_IDS) expect(() => registry.for(gameId)).not.toThrow();
  });

  it('should_accept_a_level_of_topology_any_only_in_hexa_sort_when_it_is_the_registry_of_the_suite (RN-COM-75, D-260)', () => {
    // Arrange
    const registry = LevelVariantRegistry.ofTheSuite();

    // Act
    const acceptingAny = LEVEL_GAME_IDS.filter((gameId) => registry.for(gameId).acceptsAnyTopology);

    // Assert
    expect(acceptingAny).toEqual(['hexa-sort']);
  });

  it('should_fail_when_the_variant_has_no_strategy', () => {
    // Arrange: only reachable by going around the types
    const registry = new LevelVariantRegistry({} as LevelVariantStrategies);

    // Act + Assert
    expect(() => registry.for('hexa-fit')).toThrow('hexa-fit');
  });

  it('should_not_compile_when_a_variant_with_levels_has_no_strategy', () => {
    // Arrange + Act: `tsc` fails if this line compiles, so a new `LevelGameId` cannot be left without a strategy
    // @ts-expect-error a registry needs a strategy for every LevelGameId (D-261)
    const incomplete: LevelVariantStrategies = { 'hexa-fit': new FitLevelVariantStrategy() };

    // Assert
    expect(incomplete).toBeDefined();
  });
});

describe('RN-COM-76 · the structural rules of each variant are the ones of its strategy', () => {
  it('should_check_the_rules_of_hexa_fit_when_the_strategy_is_the_one_of_hexa_fit', () => {
    // Arrange: E-HF-NIVEL with piece B of four cells breaks RN-HF-12 (a)
    const fit = LevelVariantRegistry.ofTheSuite().for('hexa-fit');
    const variant = LevelMother.fitWithPieceBOfFourCells()['variant'];

    // Act
    const errors = fit.checkStructure('hex', variant);

    // Assert
    expect(errors).toContainEqual({ path: ['variant', 'pieces'], code: 'rn-hf-12-a' });
  });

  it('should_check_the_rules_of_hexa_sort_when_the_strategy_is_the_one_of_hexa_sort', () => {
    // Arrange: a generation whose minimum height is above its maximum breaks RN-HS-12
    const sort = LevelVariantRegistry.ofTheSuite().for('hexa-sort');
    const variant = LevelMother.sortVariant();
    variant.generation = { ...variant.generation, minHeight: 9, maxHeight: 2 };

    // Act
    const errors = sort.checkStructure('any', variant);

    // Assert
    expect(errors).toEqual([{ path: ['variant', 'generation'], code: 'rn-hs-12-generation' }]);
  });

  it('should_find_no_problem_when_each_strategy_checks_the_example_of_its_variant', () => {
    // Arrange
    const registry = LevelVariantRegistry.ofTheSuite();

    // Act
    const fitErrors = registry.for('hexa-fit').checkStructure('hex', LevelMother.fitVariant());
    const sortErrors = registry
      .for('hexa-sort')
      .checkStructure('hex', LevelMother.sortVariantWithStacks());

    // Assert
    expect([...fitErrors, ...sortErrors]).toEqual([]);
  });
});

describe('D-261 · a fifth variant with levels is registered without changing the code (api #93)', () => {
  it('should_deliver_the_levels_of_topology_any_when_the_strategy_of_the_new_variant_accepts_them', () => {
    // Arrange
    const fifth = withAFifthVariant().for(FIFTH_LEVEL_GAME_ID);

    // Act
    const topologies = topologiesToDeliver(fifth, 'tri');

    // Assert
    expect(topologies).toEqual(['tri', 'any']);
  });

  it('should_keep_the_variants_of_the_suite_when_a_new_one_is_registered', () => {
    // Act
    const fit = withAFifthVariant().for('hexa-fit');

    // Assert
    expect(topologiesToDeliver(fit, 'hex')).toEqual(['hex']);
  });

  it('should_accept_a_level_of_the_new_variant_when_it_follows_its_rule', async () => {
    // Arrange
    const validation = new LevelValidationTestApi()
      .givenAFifthVariant()
      .givenTheLevel(LevelMother.fifthOfAnyTopology(FIFTH_MAX_GOAL));

    // Act
    await validation.whenItIsValidated();

    // Assert
    validation.thenItIsAcceptedWithTheColumns({
      id: 'fifth-any-001',
      gameId: FIFTH_LEVEL_GAME_ID,
      topology: 'any',
    });
  });

  it('should_reject_a_level_of_the_new_variant_with_its_own_rule_when_it_breaks_it', async () => {
    // Arrange
    const validation = new LevelValidationTestApi()
      .givenAFifthVariant()
      .givenTheLevel(LevelMother.fifthOfAnyTopology(FIFTH_MAX_GOAL + 1));

    // Act
    await validation.whenItIsValidated();

    // Assert
    validation.thenAnErrorIs('/variant/goal', 'fifth-goal');
  });

  it('should_still_check_the_rules_of_hexa_fit_when_a_new_variant_is_registered', async () => {
    // Arrange
    const validation = new LevelValidationTestApi()
      .givenAFifthVariant()
      .givenTheLevel(LevelMother.fitWithPieceBOfFourCells());

    // Act
    await validation.whenItIsValidated();

    // Assert
    validation.thenAnErrorIs('/variant/pieces', 'rn-hf-12-a');
  });
});
