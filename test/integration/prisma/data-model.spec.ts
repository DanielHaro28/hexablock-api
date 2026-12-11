import { afterAll, describe, it } from '@jest/globals';
import { DataModelTestApi } from '../../support/api/data-model.test-api.js';
import { LevelMother } from '../../support/mothers/level.mother.js';
import { UserMother } from '../../support/mothers/user.mother.js';

describe('ARQ-04-API · data model (migrations)', () => {
  afterAll(() => DataModelTestApi.close());

  describe('RN-COM-109 · email and display name are unique without regard to case', () => {
    it('should_reject_the_second_user_when_the_email_differs_only_in_case', async () => {
      // Arrange
      const model = (await DataModelTestApi.start()).givenTheUser(
        UserMother.newUser({ email: 'Ana@Example.com', displayName: 'Ana' }),
      );

      // Act
      await model.whenTheUserIsInserted(
        UserMother.newUser({ email: 'ana@example.com', displayName: 'Other name' }),
      );

      // Assert
      model.thenItIsRejectedAsADuplicate();
    });

    it('should_reject_the_second_user_when_the_display_name_differs_only_in_case', async () => {
      // Arrange
      const model = (await DataModelTestApi.start()).givenTheUser(
        UserMother.newUser({ email: 'one@example.com', displayName: 'Ana' }),
      );

      // Act
      await model.whenTheUserIsInserted(
        UserMother.newUser({ email: 'two@example.com', displayName: 'ANA' }),
      );

      // Assert
      model.thenItIsRejectedAsADuplicate();
    });

    it('should_create_users_with_the_user_role_when_no_role_is_given', async () => {
      // Arrange
      const model = await DataModelTestApi.start();

      // Act
      await model.whenTheUserIsInserted(
        UserMother.newUser({ email: 'ana@example.com', displayName: 'Ana' }),
      );

      // Assert
      model.thenTheInsertedUserHasTheRole('USER');
    });
  });

  describe('ARQ-04-API §1 · best attempts', () => {
    it('should_reject_a_second_record_when_the_same_user_game_topology_and_empty_level_repeat', async () => {
      // Arrange
      const model = (await DataModelTestApi.start())
        .givenTheUser(UserMother.newUser())
        .givenTheRecord(100);

      // Act
      await model.whenTheRecordIsInserted(200);

      // Assert
      model.thenItIsRejectedAsADuplicate();
    });

    it('should_remove_progress_and_best_attempts_when_the_user_is_deleted', async () => {
      // Arrange
      const model = (await DataModelTestApi.start())
        .givenTheUser(UserMother.newUser())
        .givenTheProgress('hexa-lines')
        .givenTheRecord(10);

      // Act
      await model.whenTheUserIsDeleted();

      // Assert
      await model.thenNoProgressNorBestAttemptIsLeft();
    });
  });

  describe('D-48 · change_seq is the cursor of the level download', () => {
    it('should_give_a_higher_change_seq_to_each_new_level_when_levels_are_inserted_in_order', async () => {
      // Arrange
      const model = (await DataModelTestApi.start()).givenTheLevel(LevelMother.fit());

      // Act
      await model.whenTheLevelIsInserted(LevelMother.fit({ id: 'fit-hex-002', order: 2 }));

      // Assert
      model.thenTheLevelComesAfter('fit-hex-001');
    });

    it('should_move_a_level_after_the_others_when_it_is_updated', async () => {
      // Arrange
      const model = (await DataModelTestApi.start())
        .givenTheLevel(LevelMother.fit())
        .givenTheLevel(LevelMother.fit({ id: 'fit-hex-002', order: 2 }));

      // Act
      await model.whenTheLevelIsUpdated('fit-hex-001', 2);

      // Assert
      model.thenTheLevelComesAfter('fit-hex-002');
    });
  });

  describe('RN-COM-116 · the migration of the results without powers (ECO-04)', () => {
    it('should_copy_every_record_and_best_attempt_as_its_result_without_powers_when_they_were_stored_before', async () => {
      // Arrange: before the migration there were no powers, and the rows had no result without powers
      const model = (await DataModelTestApi.start())
        .givenTheUser(UserMother.newUser())
        .givenABestAttemptStoredBeforeTheResultsWithoutPowers('', { score: 7500 })
        .givenABestAttemptStoredBeforeTheResultsWithoutPowers('fit-hex-001', {
          stars: 3,
          timeMs: 38000,
          moves: 3,
        });

      // Act
      await model.whenTheMigrationCopiesTheResultsWithoutPowers();

      // Assert (RN-COM-100: they keep counting for the ranking)
      await model.thenEveryBestAttemptIsAlsoItsResultWithoutPowers();
    });
  });
});
