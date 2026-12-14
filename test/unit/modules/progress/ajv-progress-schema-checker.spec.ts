import { describe, it } from '@jest/globals';
import { ProgressSchemaTestApi } from '../../../support/api/progress-schema.test-api.js';
import { ProgressMother } from '../../../support/mothers/progress.mother.js';

describe('RN-COM-86 · AjvProgressSchemaChecker (progress.schema.json)', () => {
  describe('the body of the update (progressUpdate)', () => {
    it('should_accept_the_body_when_it_is_the_example_with_only_the_changed_level', async () => {
      // Arrange
      const schema = new ProgressSchemaTestApi();

      // Act
      await schema.whenTheUpdateIsChecked(ProgressMother.changedLevel());

      // Assert
      schema.thenItIsAccepted();
    });

    it.each([
      ['no sections', {}, '/sections', 'required'],
      ['an empty sections object', { sections: {} }, '/sections', 'too-short'],
      [
        'a field that is not allowed',
        { sections: ProgressMother.record().sections, userId: 'x' },
        '/userId',
        'not-allowed',
      ],
      [
        'an unknown topology',
        { sections: ProgressMother.record({ topology: 'triangle' }).sections },
        '/sections',
        'invalid-key',
      ],
    ])(
      'should_report_the_field_and_the_rule_when_the_body_has_%s',
      async (_label, body, pointer, code) => {
        // Arrange
        const schema = new ProgressSchemaTestApi();

        // Act
        await schema.whenTheBodyIsChecked(body);

        // Assert
        schema.thenItReports({ pointer, code });
      },
    );

    it.each([null, 'sections', 7, []])(
      'should_report_the_whole_body_when_it_is_%j',
      async (body) => {
        // Arrange
        const schema = new ProgressSchemaTestApi();

        // Act
        await schema.whenTheBodyIsChecked(body);

        // Assert
        schema.thenItIsRejected();
      },
    );

    it('should_report_a_stars_value_out_of_range_when_a_fit_attempt_has_4_stars', async () => {
      // Arrange
      const schema = new ProgressSchemaTestApi();

      // Act
      await schema.whenTheUpdateIsChecked(ProgressMother.fit({ 'fit-hex-001': { stars: 4 } }));

      // Assert
      schema.thenItIsRejected();
    });

    it('should_never_repeat_the_values_that_were_sent_when_the_body_is_not_valid', async () => {
      // Arrange
      const schema = new ProgressSchemaTestApi();

      // Act
      await schema.whenTheBodyIsChecked({ sections: {}, secret: 'SECRET-VALUE' });

      // Assert
      schema.thenTheErrorsNeverShow('SECRET');
    });

    it('should_report_only_the_first_50_problems_in_their_order_when_the_body_has_more', async () => {
      // Arrange: 60 fields that are not allowed, each one a different problem
      const schema = new ProgressSchemaTestApi();
      const names = Array.from({ length: 60 }, (_, index) => `extra${index}`);
      const body = {
        sections: ProgressMother.record().sections,
        ...Object.fromEntries(names.map((name) => [name, 1])),
      };

      // Act
      await schema.whenTheBodyIsChecked(body);

      // Assert
      schema.thenItReportsExactly(
        names.slice(0, 50).map((name) => ({ pointer: `/${name}`, code: 'not-allowed' })),
      );
    });

    it('should_escape_the_name_of_the_field_when_a_field_that_is_not_allowed_has_a_tilde_and_a_slash', async () => {
      // Arrange
      const schema = new ProgressSchemaTestApi();

      // Act
      await schema.whenTheBodyIsChecked({ sections: ProgressMother.record().sections, 'a/b~c': 1 });

      // Assert
      schema.thenItReportsExactly([{ pointer: '/a~1b~0c', code: 'not-allowed' }]);
    });
  });

  describe('the progress that results for the variant of the route (gameProgress)', () => {
    it('should_accept_the_examples_when_the_shape_is_the_one_of_the_variant', async () => {
      // Arrange
      const schema = new ProgressSchemaTestApi();

      // Act
      await schema.whenTheProgressIsChecked(ProgressMother.device(), ProgressMother.linesExample());

      // Assert
      schema.thenItIsAccepted();
    });

    it('should_reject_fit_levels_when_the_variant_is_hexa_lines', async () => {
      // Arrange: the sections of the Fit example under the gameId of Lines
      const schema = new ProgressSchemaTestApi();

      // Act
      await schema.whenTheProgressIsChecked({ ...ProgressMother.device(), gameId: 'hexa-lines' });

      // Assert
      schema.thenItIsRejected();
    });

    it('should_reject_a_record_when_the_variant_is_hexa_fit', async () => {
      // Arrange
      const schema = new ProgressSchemaTestApi();

      // Act
      await schema.whenTheProgressIsChecked({
        ...ProgressMother.linesExample(),
        gameId: 'hexa-fit',
      });

      // Assert
      schema.thenItIsRejected();
    });

    it('should_reject_sort_attempts_when_the_variant_is_hexa_fit', async () => {
      // Arrange
      const schema = new ProgressSchemaTestApi();

      // Act
      await schema.whenTheProgressIsChecked({ ...ProgressMother.sort(), gameId: 'hexa-fit' });

      // Assert
      schema.thenItIsRejected();
    });

    it('should_reject_a_level_of_another_variant_when_the_attempt_has_the_right_shape', async () => {
      // Arrange: the id says `sort-` in a Hexa Fit progress
      const schema = new ProgressSchemaTestApi();

      // Act
      await schema.whenTheProgressIsChecked(ProgressMother.fit({ 'sort-hex-001': {} }));

      // Assert
      schema.thenItIsRejected();
    });

    it('should_accept_sort_attempts_when_the_variant_is_hexa_sort', async () => {
      // Arrange
      const schema = new ProgressSchemaTestApi();

      // Act
      await schema.whenTheProgressIsChecked(ProgressMother.sort());

      // Assert
      schema.thenItIsAccepted();
    });
  });

  describe('int32 bounds (2147483647 vs 2147483648)', () => {
    const INT32_MAX = 2_147_483_647;
    const INT32_OVERFLOW = 2_147_483_648;
    const ACHIEVED_AT = '2026-11-10T14:12:00Z';

    it.each<[string, ReturnType<typeof ProgressMother.record>]>([
      ['highScoreBest.score', ProgressMother.record({ score: INT32_MAX })],
      [
        'highScoreBest.score inside ranked',
        ProgressMother.recordWithPowers({
          score: INT32_MAX,
          ranked: { score: INT32_MAX, achievedAt: ACHIEVED_AT },
        }),
      ],
      ['fitAttempt.timeMs', ProgressMother.fit({ 'fit-hex-001': { timeMs: INT32_MAX } })],
      [
        'fitAttempt.timeMs inside ranked',
        ProgressMother.fitWithPowers(
          { 'fit-hex-001': { timeMs: INT32_MAX } },
          { 'fit-hex-001': { timeMs: INT32_MAX } },
        ),
      ],
      ['fitAttempt.moves', ProgressMother.fit({ 'fit-hex-001': { moves: INT32_MAX } })],
      [
        'fitAttempt.moves inside ranked',
        ProgressMother.fitWithPowers(
          { 'fit-hex-001': { moves: INT32_MAX } },
          { 'fit-hex-001': { moves: INT32_MAX } },
        ),
      ],
      ['sortAttempt.moves', ProgressMother.sort({ 'sort-hex-001': { moves: INT32_MAX } })],
      [
        'sortAttempt.moves inside ranked',
        ProgressMother.sortWithPowers(
          { 'sort-hex-001': { moves: INT32_MAX } },
          { 'sort-hex-001': { moves: INT32_MAX } },
        ),
      ],
      ['sortAttempt.score', ProgressMother.sort({ 'sort-hex-001': { score: INT32_MAX } })],
      [
        'sortAttempt.score inside ranked',
        ProgressMother.sortWithPowers(
          { 'sort-hex-001': { score: INT32_MAX } },
          { 'sort-hex-001': { score: INT32_MAX } },
        ),
      ],
    ])('should_accept_int32_max_when_%s_is_2147483647', async (_label, progress) => {
      // Arrange
      const schema = new ProgressSchemaTestApi();

      // Act
      await schema.whenTheUpdateIsChecked(progress);

      // Assert
      schema.thenItIsAccepted();

      // Act (gameProgress)
      await schema.whenTheProgressIsChecked(progress);

      // Assert (gameProgress)
      schema.thenItIsAccepted();
    });

    it.each<[string, ReturnType<typeof ProgressMother.record>, string]>([
      [
        'highScoreBest.score',
        ProgressMother.record({ score: INT32_OVERFLOW }),
        '/sections/hex/best/score',
      ],
      [
        'highScoreBest.score inside ranked',
        ProgressMother.recordWithPowers({
          score: INT32_MAX,
          ranked: { score: INT32_OVERFLOW, achievedAt: ACHIEVED_AT },
        }),
        '/sections/hex/ranked/best/score',
      ],
      [
        'fitAttempt.timeMs',
        ProgressMother.fit({ 'fit-hex-001': { timeMs: INT32_OVERFLOW } }),
        '/sections/hex/levels/fit-hex-001/timeMs',
      ],
      [
        'fitAttempt.timeMs inside ranked',
        ProgressMother.fitWithPowers(
          { 'fit-hex-001': { timeMs: 1000 } },
          { 'fit-hex-001': { timeMs: INT32_OVERFLOW } },
        ),
        '/sections/hex/ranked/levels/fit-hex-001/timeMs',
      ],
      [
        'fitAttempt.moves',
        ProgressMother.fit({ 'fit-hex-001': { moves: INT32_OVERFLOW } }),
        '/sections/hex/levels/fit-hex-001/moves',
      ],
      [
        'fitAttempt.moves inside ranked',
        ProgressMother.fitWithPowers(
          { 'fit-hex-001': { moves: 1 } },
          { 'fit-hex-001': { moves: INT32_OVERFLOW } },
        ),
        '/sections/hex/ranked/levels/fit-hex-001/moves',
      ],
      [
        'sortAttempt.moves',
        ProgressMother.sort({ 'sort-hex-001': { moves: INT32_OVERFLOW } }),
        '/sections/hex/levels/sort-hex-001/moves',
      ],
      [
        'sortAttempt.moves inside ranked',
        ProgressMother.sortWithPowers(
          { 'sort-hex-001': { moves: 5 } },
          { 'sort-hex-001': { moves: INT32_OVERFLOW } },
        ),
        '/sections/hex/ranked/levels/sort-hex-001/moves',
      ],
      [
        'sortAttempt.score',
        ProgressMother.sort({ 'sort-hex-001': { score: INT32_OVERFLOW } }),
        '/sections/hex/levels/sort-hex-001/score',
      ],
      [
        'sortAttempt.score inside ranked',
        ProgressMother.sortWithPowers(
          { 'sort-hex-001': { score: 100 } },
          { 'sort-hex-001': { score: INT32_OVERFLOW } },
        ),
        '/sections/hex/ranked/levels/sort-hex-001/score',
      ],
    ])('should_reject_too_large_when_%s_is_2147483648', async (_label, progress, pointer) => {
      // Arrange
      const schema = new ProgressSchemaTestApi();

      // Act
      await schema.whenTheUpdateIsChecked(progress);

      // Assert
      schema.thenItReports({ pointer, code: 'too-large' });

      // Act (gameProgress)
      await schema.whenTheProgressIsChecked(progress);

      // Assert (gameProgress)
      schema.thenItReports({ pointer, code: 'too-large' });
    });
  });

  describe('RN-COM-84, 86, 90 · sync batch limit of 1000 vs stored progress of 1001+ levels', () => {
    const LEVEL_IDS_1001 = Array.from(
      { length: 1001 },
      (_, index) => `fit-hex-${String(index + 1).padStart(4, '0')}`,
    );

    it('should_reject_with_too_long_when_progressUpdate_has_1001_levels_in_one_section', async () => {
      // Arrange
      const schema = new ProgressSchemaTestApi();
      const progress = ProgressMother.fitWithLevels(...LEVEL_IDS_1001);

      // Act
      await schema.whenTheUpdateIsChecked(progress);

      // Assert
      schema.thenItReports({ pointer: '/sections/hex/levels', code: 'too-long' });
    });

    it('should_accept_1001_levels_in_one_section_when_gameProgress_is_checked', async () => {
      // Arrange
      const schema = new ProgressSchemaTestApi();
      const progress = ProgressMother.fitWithLevels(...LEVEL_IDS_1001);

      // Act
      await schema.whenTheProgressIsChecked(progress);

      // Assert
      schema.thenItIsAccepted();
    });

    it('should_accept_1001_levels_in_one_section_when_allProgress_is_checked', async () => {
      // Arrange
      const schema = new ProgressSchemaTestApi();
      const progress = ProgressMother.fitWithLevels(...LEVEL_IDS_1001);

      // Act
      await schema.whenAllProgressIsChecked({ games: [progress] });

      // Assert
      schema.thenItIsAccepted();
    });
  });
});
