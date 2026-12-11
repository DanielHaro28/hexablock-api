import { describe, expect, it } from '@jest/globals';
import { PlausibilityPolicy } from '../../../../src/modules/progress/domain/plausibility-policy.js';
import {
  GAME_IDS,
  type GameId,
  type LevelsSection,
  type SortAttempt,
} from '../../../../src/modules/progress/domain/progress.js';
import { ProgressConsolidator } from '../../../../src/modules/progress/domain/progress-consolidator.js';
import {
  DEFAULT_SCORE_CAPS,
  ProgressVariantRegistry,
  progressVariantStrategies,
  type ProgressVariantStrategies,
} from '../../../../src/modules/progress/domain/progress-variant-registry.js';
import {
  FitVariantStrategy,
  HighScoreVariantStrategy,
  SortVariantStrategy,
} from '../../../../src/modules/progress/domain/progress-variant-strategy.js';
import {
  FIFTH_GAME_ID,
  FIFTH_SCORE_CAP,
  FifthVariantStrategy,
} from '../../../support/fifth-variant-strategy.js';
import { ProgressMother } from '../../../support/mothers/progress.mother.js';

const NOW = new Date('2026-11-25T12:00:00Z');

/** The registry of the suite plus the synthetic fifth variant, built as a new variant would be registered. */
const withAFifthVariant = () =>
  new ProgressVariantRegistry({
    ...progressVariantStrategies(DEFAULT_SCORE_CAPS),
    [FIFTH_GAME_ID]: new FifthVariantStrategy(),
  });

describe('D-261 · ProgressVariantRegistry', () => {
  it.each<[GameId, abstract new (...args: never[]) => object]>([
    ['hexa-lines', HighScoreVariantStrategy],
    ['hexa-merge', HighScoreVariantStrategy],
    ['hexa-fit', FitVariantStrategy],
    ['hexa-sort', SortVariantStrategy],
  ])('should_give_the_strategy_of_the_variant_when_it_is_asked_for_%s', (gameId, type) => {
    // Act
    const strategy = ProgressVariantRegistry.withCaps().for(gameId);

    // Assert
    expect(strategy).toBeInstanceOf(type);
  });

  it('should_have_a_strategy_for_every_game_id_when_it_is_built_with_the_caps', () => {
    // Arrange
    const registry = ProgressVariantRegistry.withCaps();

    // Act + Assert
    for (const gameId of GAME_IDS) expect(() => registry.for(gameId)).not.toThrow();
  });

  it('should_use_the_caps_it_was_given_when_it_is_built_with_other_caps', () => {
    // Arrange
    const registry = ProgressVariantRegistry.withCaps({ ...DEFAULT_SCORE_CAPS, 'hexa-merge': 10 });

    // Act + Assert
    expect(registry.for('hexa-merge').isPlausible({ score: 10, achievedAt: '' })).toBe(true);
    expect(registry.for('hexa-merge').isPlausible({ score: 11, achievedAt: '' })).toBe(false);
  });

  it('should_fail_when_the_variant_has_no_strategy', () => {
    // Arrange: only reachable by going around the types
    const registry = new ProgressVariantRegistry({} as ProgressVariantStrategies);

    // Act + Assert
    expect(() => registry.for('hexa-lines')).toThrow('hexa-lines');
  });

  it('should_not_compile_when_a_variant_has_no_strategy', () => {
    // Arrange + Act: `tsc` fails if this line compiles, so a new `GameId` cannot be left without a strategy
    // @ts-expect-error a registry needs a strategy for every GameId (D-261)
    const incomplete: ProgressVariantStrategies = { 'hexa-fit': new FitVariantStrategy() };

    // Assert
    expect(incomplete).toBeDefined();
  });
});

describe('D-261 · a fifth variant is registered without changing the code (api #93)', () => {
  it('should_consolidate_by_the_rule_of_the_new_variant_when_it_is_registered', () => {
    // Arrange: the Sort rule would keep the 1 move; the fifth variant orders only by score
    const consolidator = new ProgressConsolidator(withAFifthVariant());
    const fewerMoves = ProgressMother.fifthVariant({ 'fifth-any-001': { moves: 1, score: 10 } });
    const higherScore = ProgressMother.fifthVariant({ 'fifth-any-001': { moves: 9, score: 20 } });

    // Act
    const result = consolidator.consolidate(fewerMoves, higherScore);

    // Assert
    const hex = result.sections['hex'] as LevelsSection;
    expect(hex.levels['fifth-any-001'] as SortAttempt).toMatchObject({ moves: 9, score: 20 });
  });

  it('should_reject_a_score_above_the_cap_of_the_new_variant_when_it_is_registered', () => {
    // Arrange: the score is under the cap of Hexa Sort, but above the one of the fifth variant
    const policy = new PlausibilityPolicy(withAFifthVariant());
    const above = ProgressMother.fifthVariant({ 'fifth-any-001': { score: FIFTH_SCORE_CAP + 1 } });

    // Act + Assert
    expect(policy.isPlausible(FIFTH_GAME_ID, above.sections, NOW)).toBe(false);
  });

  it('should_accept_a_score_at_the_cap_of_the_new_variant_when_it_is_registered', () => {
    // Arrange
    const policy = new PlausibilityPolicy(withAFifthVariant());
    const atCap = ProgressMother.fifthVariant({ 'fifth-any-001': { score: FIFTH_SCORE_CAP } });

    // Act + Assert
    expect(policy.isPlausible(FIFTH_GAME_ID, atCap.sections, NOW)).toBe(true);
  });
});
