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
});
