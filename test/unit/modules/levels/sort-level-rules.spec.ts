import { describe, expect, it } from '@jest/globals';
import { toFieldErrors } from '../../../../src/common/application/json-pointer.js';
import type { FieldError } from '../../../../src/common/domain/domain-error.js';
import type { LevelTopology } from '../../../../src/modules/levels/domain/level-topologies.js';
import {
  type SortVariant,
  checkSortStructure as checkSortDomainStructure,
} from '../../../../src/modules/levels/domain/sort-level-rules.js';
import { defaultSortBoard } from '../../../../src/modules/levels/domain/topology-geometry.js';
import { LevelMother } from '../../../support/mothers/level.mother.js';

function checkSortStructure(topology: LevelTopology, variant: SortVariant): FieldError[] {
  return toFieldErrors(checkSortDomainStructure(topology, variant));
}

function codes(errors: readonly FieldError[]): string[] {
  return errors.map((error) => error.code);
}

describe('RN-HS-12 · structural rules of a Hexa Sort level', () => {
  describe('the examples of the contract', () => {
    it('should_pass_when_the_level_has_no_stacks_and_any_topology (sort-any-001)', () => {
      // Act
      const errors = checkSortStructure('any', LevelMother.sortVariant());

      // Assert
      expect(errors).toEqual([]);
    });

    it('should_pass_when_the_level_has_initial_stacks_on_a_hexagon_board (sort-hex-007)', () => {
      // Act
      const errors = checkSortStructure('hex', LevelMother.sortVariantWithStacks());

      // Assert
      expect(errors).toEqual([]);
    });
  });

  describe('generation parameters', () => {
    it('should_fail_when_the_minimum_height_is_above_the_maximum', () => {
      // Arrange
      const variant = LevelMother.sortVariantWithStacks();
      variant.generation = { minHeight: 5, maxHeight: 3, maxBlocks: 2 };

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toContainEqual({
        pointer: '/variant/generation',
        code: 'rn-hs-12-generation',
      });
    });

    it('should_pass_when_the_minimum_height_equals_the_maximum', () => {
      // Arrange
      const variant = LevelMother.sortVariantWithStacks();
      variant.generation = { minHeight: 4, maxHeight: 4, maxBlocks: 2 };

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toEqual([]);
    });
  });

  describe('initial stacks and the board', () => {
    it('should_fail_when_a_stack_is_outside_the_default_board', () => {
      // Arrange: (3, 0) is outside the hexagon of radius 2
      const variant = LevelMother.sortVariantWithStacks();
      variant.initialStacks![1]!.cell = [3, 0];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toContainEqual({
        pointer: '/variant/initialStacks/1/cell',
        code: 'rn-hs-12-board',
      });
    });

    it('should_accept_a_stack_in_a_cell_of_the_custom_board_when_the_level_declares_a_board', () => {
      // Arrange: a board with a cell that the default one does not have
      const variant = LevelMother.sortVariantWithStacks();
      variant.board = [...defaultSortBoard('hex'), [3, 0]];
      variant.initialStacks![1]!.cell = [3, 0];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toEqual([]);
    });

    it('should_fail_when_a_stack_is_outside_the_custom_board', () => {
      // Arrange: the board is two cells and the stack is on a third
      const variant = LevelMother.sortVariantWithStacks();
      variant.board = [
        [0, 0],
        [1, 0],
      ];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toContainEqual({
        pointer: '/variant/initialStacks/0/cell',
        code: 'rn-hs-12-board',
      });
    });

    it('should_fail_when_two_stacks_are_in_the_same_cell', () => {
      // Arrange
      const variant = LevelMother.sortVariantWithStacks();
      variant.initialStacks![1]!.cell = [2, -2];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toContainEqual({
        pointer: '/variant/initialStacks/1/cell',
        code: 'duplicate-cell',
      });
    });

    it('should_fail_when_the_custom_board_repeats_a_cell', () => {
      // Arrange
      const variant = LevelMother.sortVariantWithStacks();
      variant.board = [...defaultSortBoard('hex'), [0, 0]];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toContainEqual({ pointer: '/variant/board/19', code: 'duplicate-cell' });
    });

    it('should_report_only_the_dimension_when_a_cell_has_the_wrong_length_for_the_topology', () => {
      // Arrange: a cube cell in a hexagon level
      const variant = LevelMother.sortVariantWithStacks();
      variant.initialStacks![0]!.cell = [2, -2, 0];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toEqual([
        { pointer: '/variant/initialStacks/0/cell', code: 'cell-dimension' },
      ]);
    });

    it('should_use_the_default_board_of_the_topology_when_the_level_is_square', () => {
      // Arrange: the default square board is 4 wide and 5 tall
      const variant = LevelMother.sortVariantWithStacks();
      variant.initialStacks = [
        { cell: [3, 4], stack: ['red'] },
        { cell: [4, 0], stack: ['red'] },
      ];

      // Act
      const errors = checkSortStructure('square', variant);

      // Assert
      expect(errors).toEqual([
        { pointer: '/variant/initialStacks/1/cell', code: 'rn-hs-12-board' },
      ]);
    });
  });

  describe('colours and the top block', () => {
    it('should_fail_when_a_tile_has_a_colour_that_is_not_in_the_palette', () => {
      // Arrange
      const variant = LevelMother.sortVariantWithStacks();
      variant.initialStacks![0]!.stack = ['green', 'orange'];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toContainEqual({
        pointer: '/variant/initialStacks/0/stack/1',
        code: 'rn-hs-12-color',
      });
    });

    it('should_fail_when_the_top_block_has_10_tiles_of_the_same_colour', () => {
      // Arrange
      const variant = LevelMother.sortVariantWithStacks();
      variant.initialStacks![0]!.stack = ['blue', ...Array<string>(10).fill('red')];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toContainEqual({
        pointer: '/variant/initialStacks/0/stack',
        code: 'rn-hs-12-top',
      });
    });

    it('should_pass_when_the_top_block_has_9_tiles', () => {
      // Arrange
      const variant = LevelMother.sortVariantWithStacks();
      variant.initialStacks![0]!.stack = ['blue', ...Array<string>(9).fill('red')];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toEqual([]);
    });

    it('should_pass_when_a_block_of_10_tiles_is_not_on_top', () => {
      // Arrange: only the block on top counts (RN-HS-12)
      const variant = LevelMother.sortVariantWithStacks();
      variant.initialStacks![0]!.stack = [...Array<string>(10).fill('red'), 'blue'];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toEqual([]);
    });
  });

  describe('at least one empty cell', () => {
    function fillBoard(cells: number): SortVariant {
      const variant = LevelMother.sortVariantWithStacks();
      variant.initialStacks = defaultSortBoard('hex')
        .slice(0, cells)
        .map((cell) => ({ cell, stack: ['red'] }));
      return variant;
    }

    it('should_pass_when_one_cell_of_the_board_is_left_empty', () => {
      // Act
      const errors = checkSortStructure('hex', fillBoard(18));

      // Assert
      expect(errors).toEqual([]);
    });

    it('should_fail_when_the_stacks_fill_every_cell_of_the_board', () => {
      // Act
      const errors = checkSortStructure('hex', fillBoard(19));

      // Assert
      expect(codes(errors)).toEqual(['rn-hs-12-empty']);
      expect(errors[0]?.pointer).toBe('/variant/initialStacks');
    });
  });

  it('should_report_every_broken_rule_when_several_are_broken', () => {
    // Arrange
    const variant = LevelMother.sortVariantWithStacks();
    variant.generation = { minHeight: 6, maxHeight: 2, maxBlocks: 1 };
    variant.initialStacks![0]!.stack = ['pink'];

    // Act
    const errors = checkSortStructure('hex', variant);

    // Assert
    expect(codes(errors)).toEqual(
      expect.arrayContaining(['rn-hs-12-generation', 'rn-hs-12-color']),
    );
  });
});

describe('RN-HS-13 · modifiers of a Hexa Sort level', () => {
  it('should_pass_when_the_level_has_a_wasp_a_honey_cell_and_a_covered_comb', () => {
    // Act
    const errors = checkSortStructure('hex', LevelMother.sortVariantWithModifiers());

    // Assert
    expect(errors).toEqual([]);
  });

  describe('cells on the board, each one once', () => {
    it.each([
      [
        'a wasp',
        (variant: SortVariant) => (variant.wasps![0]!.cell = [3, 0]),
        '/variant/wasps/0/cell',
      ],
      [
        'a honey cell',
        (variant: SortVariant) => (variant.honeyCells![0] = [3, 0]),
        '/variant/honeyCells/0',
      ],
      [
        'a covered comb',
        (variant: SortVariant) => (variant.covered![0]!.cell = [3, 0]),
        '/variant/covered/0/cell',
      ],
    ])('should_fail_when_%s_is_outside_the_board', (_label, moveOut, pointer) => {
      // Arrange: (3, 0) is outside the hexagon of radius 2
      const variant = LevelMother.sortVariantWithModifiers();
      moveOut(variant);

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toContainEqual({ pointer, code: 'rn-hs-13-board' });
    });

    it('should_accept_a_modifier_in_a_cell_of_the_custom_board_when_the_level_declares_a_board', () => {
      // Arrange: a board with a cell that the default one does not have
      const variant = LevelMother.sortVariantWithModifiers();
      variant.board = [...defaultSortBoard('hex'), [3, 0]];
      variant.honeyCells = [[3, 0]];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toEqual([]);
    });

    it('should_fail_when_two_modifiers_are_in_the_same_cell', () => {
      // Arrange: the covered comb goes on the honey cell (0, 0)
      const variant = LevelMother.sortVariantWithModifiers();
      variant.covered![0]!.cell = [0, 0];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toEqual([{ pointer: '/variant/covered/0/cell', code: 'duplicate-cell' }]);
    });

    it('should_report_only_the_dimension_when_a_modifier_cell_has_the_wrong_length_for_the_topology', () => {
      // Arrange: a cube cell in a hexagon level
      const variant = LevelMother.sortVariantWithModifiers();
      variant.honeyCells = [[0, 0, 0]];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toEqual([{ pointer: '/variant/honeyCells/0', code: 'cell-dimension' }]);
    });
  });

  describe('modifiers and initial stacks', () => {
    it('should_fail_when_a_wasp_is_on_a_cell_without_an_initial_stack', () => {
      // Arrange: (0, 1) is on the board and empty
      const variant = LevelMother.sortVariantWithModifiers();
      variant.wasps![0]!.cell = [0, 1];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toEqual([{ pointer: '/variant/wasps/0/cell', code: 'rn-hs-13-wasp' }]);
    });

    it('should_fail_when_a_honey_cell_is_on_an_initial_stack', () => {
      // Arrange: (-1, -1) has a stack
      const variant = LevelMother.sortVariantWithModifiers();
      variant.honeyCells = [[-1, -1]];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toEqual([{ pointer: '/variant/honeyCells/0', code: 'rn-hs-13-stack' }]);
    });

    it('should_fail_when_a_covered_comb_is_on_an_initial_stack', () => {
      // Arrange: (-1, -1) has a stack
      const variant = LevelMother.sortVariantWithModifiers();
      variant.covered![0]!.cell = [-1, -1];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toEqual([{ pointer: '/variant/covered/0/cell', code: 'rn-hs-13-stack' }]);
    });
  });

  describe('an empty cell without counting the covered combs', () => {
    /** The two stacks of sort-hex-007, the honey cell at (0, 0) and a covered comb on every other cell but `free`. */
    function coverAllBut(free: readonly number[][]): SortVariant {
      const variant = LevelMother.sortVariantWithModifiers();
      const taken = ['2,-2', '-1,-1', '0,0', ...free.map((cell) => cell.join(','))];
      variant.covered = defaultSortBoard('hex')
        .filter((cell) => !taken.includes(cell.join(',')))
        .map((cell) => ({ cell, goals: 1 }));
      return variant;
    }

    it('should_pass_when_the_covered_combs_leave_one_empty_cell', () => {
      // Act: the honey cell (0, 0) is an empty cell too
      const errors = checkSortStructure('hex', coverAllBut([]));

      // Assert
      expect(errors).toEqual([]);
    });

    it('should_fail_when_the_covered_combs_close_every_cell_without_a_stack', () => {
      // Arrange: the honey cell is moved under a comb, so no cell is left
      const variant = coverAllBut([]);
      variant.honeyCells = [];
      variant.covered!.push({ cell: [0, 0], goals: 1 });

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(errors).toEqual([{ pointer: '/variant/covered', code: 'rn-hs-13-empty' }]);
    });

    it('should_report_only_rn_hs_12_when_the_stacks_alone_fill_the_board', () => {
      // Arrange: a stack on every cell and the comb on one of them
      const variant = LevelMother.sortVariantWithModifiers();
      variant.initialStacks = defaultSortBoard('hex').map((cell) => ({ cell, stack: ['red'] }));
      variant.honeyCells = [];

      // Act
      const errors = checkSortStructure('hex', variant);

      // Assert
      expect(codes(errors)).toContain('rn-hs-12-empty');
      expect(codes(errors)).not.toContain('rn-hs-13-empty');
    });
  });
});
