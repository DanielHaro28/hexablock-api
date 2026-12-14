import { describe, expect, it } from '@jest/globals';
import type { LevelsSection } from '../../../../src/modules/progress/domain/progress.js';
import { RankedResults } from '../../../../src/modules/progress/domain/ranked-results.js';
import { ProgressMother } from '../../../support/mothers/progress.mother.js';

// RankedResults is a set of pure functions over a section, so it is called directly with the sections of
// ProgressMother (ESTRATEGIA-PRUEBAS §5.1).

describe('RN-COM-116 · the results without powers of a section (D-278)', () => {
  it('should_take_every_level_as_without_powers_when_the_section_has_no_ranked', () => {
    // Arrange
    const section = ProgressMother.fitWithLevels('fit-hex-001').sections['hex'] as LevelsSection;

    // Act
    const ranked = RankedResults.ofLevels(section);

    // Assert
    expect(ranked).toEqual({ levels: section.levels });
  });

  it('should_reject_a_ranked_level_when_the_section_does_not_have_it', () => {
    // Arrange
    const progress = ProgressMother.fitWithPowers({ 'fit-hex-001': {} }, { 'fit-hex-009': {} });

    // Act
    const errors = RankedResults.levelsNotCompleted(progress.sections);

    // Assert
    expect(errors).toEqual([
      { path: ['sections', 'hex', 'ranked', 'levels', 'fit-hex-009'], code: 'rn-com-116' },
    ]);
  });

  it('should_accept_the_ranked_levels_when_the_section_has_each_of_them', () => {
    // Arrange
    const progress = ProgressMother.fitWithPowers(
      { 'fit-hex-001': {}, 'fit-hex-002': {} },
      { 'fit-hex-001': {} },
    );

    // Act
    const errors = RankedResults.levelsNotCompleted(progress.sections);

    // Assert
    expect(errors).toEqual([]);
  });

  it('should_drop_ranked_when_it_is_the_same_as_the_results', () => {
    // Arrange: every level was completed without powers too
    const progress = ProgressMother.fitWithPowers({ 'fit-hex-001': {} }, { 'fit-hex-001': {} });
    const section = progress.sections['hex'] as LevelsSection;

    // Act
    const canonical = RankedResults.canonical(section);

    // Assert
    expect(canonical).toEqual({ kind: 'levels', levels: section.levels });
  });

  it('should_keep_ranked_when_a_level_was_completed_only_with_powers', () => {
    // Arrange
    const section = ProgressMother.fitWithPowers({ 'fit-hex-001': {} }).sections[
      'hex'
    ] as LevelsSection;

    // Act
    const canonical = RankedResults.canonical(section);

    // Assert
    expect(canonical).toBe(section);
  });
});
