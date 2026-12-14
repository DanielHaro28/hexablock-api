import { describe, it } from '@jest/globals';
import { LevelValidationTestApi } from '../../../support/api/level-validation.test-api.js';
import { LevelMother } from '../../../support/mothers/level.mother.js';

describe('RN-COM-71, SEC-API-10 · AjvLevelSchemaChecker (level.schema.json)', () => {
  it.each([
    'E-HF-NIVEL.fit-hex-001.level.json',
    'sort-any-001.level.json',
    'sort-hex-007.level.json',
  ])('should_accept_the_level_when_it_is_the_example_%s', async (file) => {
    // Arrange
    const schema = new LevelValidationTestApi().givenTheLevel(LevelMother.example(file));

    // Act
    await schema.whenTheSchemaChecksIt();

    // Assert
    schema.thenItIsValid();
  });

  it('should_report_the_missing_property_with_its_pointer_when_a_required_field_is_absent', async () => {
    // Arrange
    const level = LevelMother.sortOfAnyTopology();
    delete level['name'];
    const schema = new LevelValidationTestApi().givenTheLevel(level);

    // Act
    await schema.whenTheSchemaChecksIt();

    // Assert
    schema.thenAnErrorIs('/name', 'required');
  });

  it('should_report_the_property_when_the_level_has_a_field_that_is_not_allowed', async () => {
    // Arrange
    const schema = new LevelValidationTestApi().givenTheLevel(
      LevelMother.sortOfAnyTopology({ solution: 'secret' }),
    );

    // Act
    await schema.whenTheSchemaChecksIt();

    // Assert
    schema.thenAnErrorIs('/solution', 'not-allowed');
  });

  it('should_report_the_property_inside_the_variant_when_the_variant_has_an_unknown_field', async () => {
    // Arrange
    const schema = new LevelValidationTestApi().givenTheLevel(
      LevelMother.sortOfAnyTopology({ variant: { extra: 1 } }),
    );

    // Act
    await schema.whenTheSchemaChecksIt();

    // Assert
    schema.thenAnErrorIs('/variant/extra', 'not-allowed');
  });

  it.each([
    ['an id with the wrong format', { id: 'Fit_Hex_1' }, '/id', 'invalid-format'],
    ['an unknown variant', { gameId: 'hexa-lines' }, '/gameId', 'invalid-value'],
    ['an order of 0', { order: 0 }, '/order', 'too-small'],
    ['a version that is not an integer', { version: 1.5 }, '/version', 'invalid-type'],
    ['an id that is not a string', { id: 7 }, '/id', 'invalid-type'],
  ])(
    'should_report_the_field_and_the_rule_when_the_level_has_%s',
    async (_label, change, pointer, code) => {
      // Arrange
      const schema = new LevelValidationTestApi().givenTheLevel(
        LevelMother.sortOfAnyTopology(change),
      );

      // Act
      await schema.whenTheSchemaChecksIt();

      // Assert
      schema.thenAnErrorIs(pointer, code);
    },
  );

  it('should_report_the_prefix_when_a_hexa_fit_id_does_not_start_with_fit', async () => {
    // Arrange
    const schema = new LevelValidationTestApi().givenTheLevel(
      LevelMother.fit({ id: 'sort-hex-001' }),
    );

    // Act
    await schema.whenTheSchemaChecksIt();

    // Assert
    schema.thenAnErrorIs('/id', 'invalid-format');
  });

  it('should_report_the_topology_when_a_hexa_fit_level_has_topology_any', async () => {
    // Arrange
    const schema = new LevelValidationTestApi().givenTheLevel(LevelMother.fit({ topology: 'any' }));

    // Act
    await schema.whenTheSchemaChecksIt();

    // Assert
    schema.thenAnErrorPointsTo('/topology');
  });

  it('should_report_the_stacks_when_a_level_with_topology_any_has_initial_stacks', async () => {
    // Arrange
    const schema = new LevelValidationTestApi().givenTheLevel(
      LevelMother.sortOfAnyTopology({
        variant: { initialStacks: [{ cell: [0, 0], stack: ['red'] }] },
      }),
    );

    // Act
    await schema.whenTheSchemaChecksIt();

    // Assert
    schema.thenAnErrorPointsInside('/variant/initialStacks');
  });

  it('should_report_the_item_when_a_palette_repeats_a_colour', async () => {
    // Arrange
    const schema = new LevelValidationTestApi().givenTheLevel(
      LevelMother.sortOfAnyTopology({ variant: { palette: ['red', 'red', 'blue'] } }),
    );

    // Act
    await schema.whenTheSchemaChecksIt();

    // Assert
    schema.thenAnErrorIs('/variant/palette', 'duplicate-item');
  });

  it.each([
    ['null', null],
    ['a string', 'level'],
    ['an array', []],
    ['a number', 7],
  ])('should_report_the_whole_body_when_the_body_is_%s', async (_label, body) => {
    // Arrange
    const schema = new LevelValidationTestApi().givenTheLevel(body);

    // Act
    await schema.whenTheSchemaChecksIt();

    // Assert
    schema.thenItIsRejected();
    schema.thenEveryErrorPointsIntoTheBody();
  });

  it('should_never_repeat_the_submitted_values_when_the_level_is_not_valid', async () => {
    // Arrange
    const schema = new LevelValidationTestApi().givenTheLevel(
      LevelMother.sortOfAnyTopology({ id: 'SECRET-VALUE', extra: 'SECRET-EXTRA' }),
    );

    // Act
    await schema.whenTheSchemaChecksIt();

    // Assert
    schema.thenNoErrorShows('SECRET');
  });

  it('should_return_the_same_error_once_when_a_rule_fails_in_several_branches', async () => {
    // Arrange
    const schema = new LevelValidationTestApi().givenTheLevel(LevelMother.fit({ id: 'x' }));

    // Act
    await schema.whenTheSchemaChecksIt();

    // Assert
    schema.thenNoErrorIsRepeated();
  });

  describe('int32 bounds (2147483647 vs 2147483648)', () => {
    const INT32_MAX = 2_147_483_647;
    const INT32_OVERFLOW = 2_147_483_648;

    it('should_accept_2147483647_when_version_is_at_the_int32_limit', async () => {
      // Arrange
      const schema = new LevelValidationTestApi().givenTheLevel(
        LevelMother.fit({ version: INT32_MAX }),
      );

      // Act
      await schema.whenTheSchemaChecksIt();

      // Assert
      schema.thenItIsValid();
    });

    it('should_reject_2147483648_when_version_exceeds_int32', async () => {
      // Arrange
      const schema = new LevelValidationTestApi().givenTheLevel(
        LevelMother.fit({ version: INT32_OVERFLOW }),
      );

      // Act
      await schema.whenTheSchemaChecksIt();

      // Assert
      schema.thenAnErrorIs('/version', 'too-large');
    });

    it('should_accept_2147483647_when_starThresholds_moves_and_timeMs_are_at_the_int32_limit', async () => {
      // Arrange
      const schema = new LevelValidationTestApi().givenTheLevel(
        LevelMother.fit({
          variant: { starThresholds: { moves: INT32_MAX, timeMs: INT32_MAX } },
        }),
      );

      // Act
      await schema.whenTheSchemaChecksIt();

      // Assert
      schema.thenItIsValid();
    });

    it.each([
      ['moves', { moves: INT32_OVERFLOW, timeMs: 60000 }, '/variant/starThresholds/moves'],
      ['timeMs', { moves: 5, timeMs: INT32_OVERFLOW }, '/variant/starThresholds/timeMs'],
    ])(
      'should_reject_2147483648_when_starThresholds_%s_exceeds_int32',
      async (_label, starThresholds, pointer) => {
        // Arrange
        const schema = new LevelValidationTestApi().givenTheLevel(
          LevelMother.fit({ variant: { starThresholds } }),
        );

        // Act
        await schema.whenTheSchemaChecksIt();

        // Assert
        schema.thenAnErrorIs(pointer, 'too-large');
      },
    );
  });
});
