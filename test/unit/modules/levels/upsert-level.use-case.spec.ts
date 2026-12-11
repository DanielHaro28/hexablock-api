import { describe, it } from '@jest/globals';
import { LevelsTestApi } from '../../../support/api/levels.test-api.js';
import { LevelMother } from '../../../support/mothers/level.mother.js';

describe('LVL-02 · UpsertLevelUseCase', () => {
  describe('publishing a new level (POST)', () => {
    it('should_store_the_level_and_return_it_when_the_level_is_valid', async () => {
      // Arrange
      const level = LevelMother.fit();
      const levels = new LevelsTestApi();

      // Act
      await levels.whenTheAdministratorPublishes(level);

      // Assert
      levels.thenItAnswersTheLevel(level);
      levels.thenTheStoredVersionIs(1);
    });

    it('should_answer_level_exists_when_a_level_with_that_id_is_already_published', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenThePublishedLevel(LevelMother.fit());

      // Act
      await levels.whenTheAdministratorPublishes(LevelMother.fit({ version: 2 }));

      // Assert
      levels.thenItAnswersLevelExists();
    });

    it('should_reject_and_store_nothing_when_the_level_is_not_valid', async () => {
      // Arrange
      const levels = new LevelsTestApi();

      // Act
      await levels.whenTheAdministratorPublishes(LevelMother.fitWithPieceBOfFourCells());

      // Assert
      levels.thenItRejectsTheLevel();
      levels.thenNothingIsStored();
    });

    it('should_reject_for_the_level_and_not_for_the_conflict_when_it_is_both_invalid_and_repeated', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenThePublishedLevel(LevelMother.fit());

      // Act
      await levels.whenTheAdministratorPublishes(LevelMother.fit({ version: 2, order: 0 }));

      // Assert
      levels.thenItRejectsTheLevel();
    });
  });

  describe('updating a published level (PUT)', () => {
    it('should_store_the_new_version_and_return_the_level_when_the_version_is_higher', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenThePublishedLevel(LevelMother.fit({ version: 1 }));

      // Act
      await levels.whenTheAdministratorUpdates(LevelMother.fit({ version: 2 }));

      // Assert
      levels.thenItAnswersTheVersion(2);
      levels.thenTheStoredVersionIs(2);
    });

    it('should_answer_stale_version_when_the_version_is_the_same_as_the_stored_one', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenThePublishedLevel(LevelMother.fit({ version: 1 }));

      // Act
      await levels.whenTheAdministratorUpdates(LevelMother.fit({ version: 1 }));

      // Assert
      levels.thenItAnswersStaleVersion();
      levels.thenTheStoredVersionIs(1);
    });

    it('should_answer_stale_version_when_the_version_is_lower_than_the_stored_one', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenThePublishedLevel(LevelMother.fit({ version: 5 }));

      // Act
      await levels.whenTheAdministratorUpdates(LevelMother.fit({ version: 3 }));

      // Assert
      levels.thenItAnswersStaleVersion();
    });

    it('should_leave_the_version_check_to_the_store_when_a_level_is_updated', async () => {
      // Arrange: the store checks the version in the statement that writes, so a read before would be redundant
      const levels = new LevelsTestApi().givenThePublishedLevel(LevelMother.fit({ version: 1 }));

      // Act
      await levels.whenTheAdministratorUpdates(LevelMother.fit({ version: 2 }));

      // Assert
      levels.thenTheStoredVersionWasNotReadBeforeTheUpdate();
    });

    it('should_answer_stale_version_without_reading_the_version_first_when_it_is_not_higher', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenThePublishedLevel(LevelMother.fit({ version: 2 }));

      // Act
      await levels.whenTheAdministratorUpdates(LevelMother.fit({ version: 2 }));

      // Assert
      levels.thenItAnswersStaleVersion();
      levels.thenTheStoredVersionWasNotReadBeforeTheUpdate();
    });

    it('should_answer_not_found_when_no_level_has_the_id_of_the_route', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenThePublishedLevel(LevelMother.fit({ version: 1 }));

      // Act
      await levels.whenTheAdministratorUpdates(LevelMother.fit({ version: 2, id: 'fit-hex-002' }));

      // Assert
      levels.thenItAnswersNotFound();
    });

    it('should_reject_with_a_validation_error_in_id_when_the_id_of_the_body_is_not_the_one_of_the_route', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenThePublishedLevel(LevelMother.fit({ version: 1 }));

      // Act
      await levels.whenTheAdministratorUpdates(LevelMother.fit({ version: 2 }), 'fit-hex-002');

      // Assert
      levels.thenItRejectsTheField('/id', 'id-mismatch');
      levels.thenTheStoredVersionIs(1);
    });

    it('should_reject_for_the_level_when_the_new_version_is_not_valid', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenThePublishedLevel(LevelMother.fit({ version: 1 }));

      // Act
      await levels.whenTheAdministratorUpdates(LevelMother.fit({ version: 2, order: 0 }));

      // Assert
      levels.thenItRejectsTheLevel();
      levels.thenTheStoredVersionIs(1);
    });
  });
});
