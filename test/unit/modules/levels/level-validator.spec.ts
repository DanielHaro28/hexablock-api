import { describe, it } from '@jest/globals';
import { LevelValidationTestApi } from '../../../support/api/level-validation.test-api.js';
import { LevelMother } from '../../../support/mothers/level.mother.js';

describe('RN-COM-71 · LevelValidator (schema and structure)', () => {
  describe('a valid level', () => {
    it('should_return_the_level_with_its_indexed_columns_when_it_is_the_hexa_fit_example', async () => {
      // Arrange
      const validation = new LevelValidationTestApi().givenTheLevel(LevelMother.fit());

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenItIsAcceptedWithTheColumns({
        id: 'fit-hex-001',
        gameId: 'hexa-fit',
        topology: 'hex',
        order: 1,
        version: 1,
      });
      validation.thenItKeepsTheWholeLevel();
    });

    it.each(['sort-any-001.level.json', 'sort-hex-007.level.json'])(
      'should_accept_the_hexa_sort_example_%s',
      async (file) => {
        // Arrange
        const validation = new LevelValidationTestApi().givenTheLevel(LevelMother.example(file));

        // Act
        await validation.whenItIsValidated();

        // Assert
        validation.thenItIsValid();
      },
    );
  });

  describe('the schema comes first', () => {
    it('should_reject_with_the_errors_of_the_schema_when_a_field_is_missing', async () => {
      // Arrange
      const level = LevelMother.sortOfAnyTopology();
      delete level['variant'];
      const validation = new LevelValidationTestApi().givenTheLevel(level);

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenAnErrorIs('/variant', 'required');
    });

    it('should_not_run_the_structural_rules_when_the_schema_fails', async () => {
      // Arrange: a schema error and, in the same level, a structural one (B with 4 cells)
      const validation = new LevelValidationTestApi().givenTheLevel(
        LevelMother.fitWithPieceBOfFourCells({ order: 0 }),
      );

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenAnErrorIs('/order', 'too-small');
      validation.thenNoErrorHasACodeStartingWith('rn-hf-12');
    });

    it('should_reject_when_the_body_is_not_an_object', async () => {
      // Arrange
      const validation = new LevelValidationTestApi().givenTheLevel('a level');

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenItIsRejected();
    });
  });

  describe('the structural rules of the variant', () => {
    it('should_reject_with_the_rule_when_a_hexa_fit_piece_breaks_rn_hf_12', async () => {
      // Arrange
      const validation = new LevelValidationTestApi().givenTheLevel(
        LevelMother.fitWithPieceBOfFourCells(),
      );

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenAnErrorIs('/variant/pieces', 'rn-hf-12-a');
    });

    it('should_reject_with_the_rule_when_a_hexa_sort_stack_breaks_rn_hs_12', async () => {
      // Arrange
      const variant = LevelMother.sortVariantWithStacks();
      variant.initialStacks![0]!.cell = [3, 0];
      const validation = new LevelValidationTestApi().givenTheLevel(
        LevelMother.sortWithStacks({ variant }),
      );

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenAnErrorIs('/variant/initialStacks/0/cell', 'rn-hs-12-board');
    });
  });

  describe('RN-HS-13 · the modifiers of a Hexa Sort level', () => {
    it('should_accept_the_level_when_it_declares_a_wasp_a_honey_cell_and_a_covered_comb', async () => {
      // Arrange
      const validation = new LevelValidationTestApi().givenTheLevel(
        LevelMother.sortWithModifiers(),
      );

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenItIsValid();
    });

    it.each([
      ['wasps', [{ cell: [0, 0], goals: 1 }]],
      ['honeyCells', [[0, 0]]],
      ['covered', [{ cell: [0, 0], goals: 1 }]],
    ])('should_reject_when_a_level_with_topology_any_declares_%s', async (field, modifiers) => {
      // Arrange: with topology any the board is the one the player chose, so no cell can be named (RN-COM-75)
      const validation = new LevelValidationTestApi().givenTheLevel(
        LevelMother.sortOfAnyTopology({ variant: { [field]: modifiers } }),
      );

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenAnErrorIs(`/variant/${field}`, 'too-long');
    });

    it.each([
      ['wasps', 0, 'too-small'],
      ['wasps', 4, 'too-large'],
      ['covered', 0, 'too-small'],
      ['covered', 4, 'too-large'],
    ])('should_reject_when_the_%s_need_%i_goals', async (field, goals, code) => {
      // Arrange: n goes from 1 to 3 (RN-HS-102, RN-HS-104)
      const validation = new LevelValidationTestApi().givenTheLevel(
        LevelMother.sortWithModifiers({ variant: { [field]: [{ cell: [2, -2], goals }] } }),
      );

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenAnErrorIs(`/variant/${field}/0/goals`, code);
    });

    it('should_reject_with_the_rule_when_a_wasp_is_not_on_an_initial_stack', async () => {
      // Arrange
      const validation = new LevelValidationTestApi().givenTheLevel(
        LevelMother.sortWithModifiers({ variant: { wasps: [{ cell: [0, 1], goals: 2 }] } }),
      );

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenAnErrorIs('/variant/wasps/0/cell', 'rn-hs-13-wasp');
    });
  });

  describe('RN-HF-14 · the modifiers of a Hexa Fit level', () => {
    it('should_accept_the_level_when_it_has_an_anchored_a_spare_and_a_piece_without_rotation', async () => {
      // Arrange
      const validation = new LevelValidationTestApi().givenTheLevel(LevelMother.fitWithModifiers());

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenItIsValid();
    });

    it.each(['anchored', 'spare', 'noRotate'])(
      'should_reject_when_%s_is_not_a_boolean',
      async (modifier) => {
        // Arrange
        const level = LevelMother.fitWithModifiers();
        const variant = level['variant'] as { pieces: Record<string, unknown>[] };
        variant.pieces[0]![modifier] = 'yes';
        const validation = new LevelValidationTestApi().givenTheLevel(level);

        // Act
        await validation.whenItIsValidated();

        // Assert
        validation.thenAnErrorIs(`/variant/pieces/0/${modifier}`, 'invalid-type');
      },
    );

    it('should_reject_with_the_rule_when_a_spare_piece_has_cells_in_the_solution', async () => {
      // Arrange
      const variant = LevelMother.fitVariantWithModifiers();
      variant.solution['C'] = [
        [0, 0],
        [1, 0],
      ];
      const validation = new LevelValidationTestApi().givenTheLevel(
        LevelMother.fitWithModifiers({ variant }),
      );

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenAnErrorIs('/variant/solution/C', 'rn-hf-14-d');
    });
  });

  describe('RN-COM-70 · the id says the variant and the topology (D-47)', () => {
    it('should_reject_when_the_topology_of_the_id_is_not_the_topology_of_the_level', async () => {
      // Arrange: `fit-hex-001` with topology square
      const validation = new LevelValidationTestApi().givenTheLevel(
        LevelMother.fit({ topology: 'square' }),
      );

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenAnErrorIs('/id', 'rn-com-70-id');
    });

    it('should_accept_the_id_of_a_sort_level_with_topology_any', async () => {
      // Arrange
      const validation = new LevelValidationTestApi().givenTheLevel(
        LevelMother.sortOfAnyTopology(),
      );

      // Act
      await validation.whenItIsValidated();

      // Assert
      validation.thenItIsValid();
    });
  });
});
