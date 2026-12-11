import { describe, it } from '@jest/globals';
import { LevelsTestApi } from '../../../support/api/levels.test-api.js';
import { FIFTH_LEVEL_GAME_ID } from '../../../support/fifth-variant-level.js';
import { LevelMother } from '../../../support/mothers/level.mother.js';

describe('LVL-01 · ListLevelsUseCase', () => {
  describe('the first page (no cursor)', () => {
    it('should_return_every_level_of_the_variant_and_topology_when_there_is_no_cursor', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenTheLevelChanges(
        LevelMother.change(1n, 'fit-hex-001'),
        LevelMother.change(2n, 'fit-hex-002'),
        LevelMother.change(3n, 'fit-square-001'),
        LevelMother.change(4n, 'sort-hex-001'),
      );

      // Act
      await levels.whenTheAppDownloads();

      // Assert
      levels.thenTheLevelsAre('fit-hex-001', 'fit-hex-002');
      levels.thenTheStoreWasAskedFromTheStart();
    });

    it('should_return_the_cursor_of_the_last_level_when_the_page_has_levels', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenTheLevelChanges(
        LevelMother.change(5n, 'fit-hex-001'),
        LevelMother.change(9n, 'fit-hex-002'),
      );

      // Act
      await levels.whenTheAppDownloads();

      // Assert
      levels.thenTheNextCursorIsAt(9n);
    });

    it('should_return_a_cursor_from_the_start_and_no_levels_when_nothing_was_published', async () => {
      // Arrange
      const levels = new LevelsTestApi();

      // Act
      await levels.whenTheAppDownloads();

      // Assert
      levels.thenThereAreNoLevels();
      levels.thenTheNextCursorIsAt(0n);
    });
  });

  describe('with a cursor', () => {
    it('should_return_only_the_levels_changed_after_the_cursor_when_a_cursor_is_given', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenTheLevelChanges(
        LevelMother.change(1n, 'fit-hex-001'),
        LevelMother.change(2n, 'fit-hex-002'),
        LevelMother.change(7n, 'fit-hex-003'),
      );

      // Act
      await levels.whenTheAppDownloadsAfter(2n);

      // Assert
      levels.thenTheLevelsAre('fit-hex-003');
      levels.thenTheNextCursorIsAt(7n);
    });

    it('should_return_an_empty_list_and_the_same_cursor_when_nothing_changed', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenTheLevelChanges(
        LevelMother.change(1n, 'fit-hex-001'),
      );

      // Act
      await levels.whenTheAppDownloadsAfter(1n);

      // Assert
      levels.thenThereAreNoLevels();
      levels.thenTheNextCursorIsTheOneItSent();
    });

    it('should_return_a_level_again_when_it_was_updated_after_the_cursor', async () => {
      // Arrange: the same level, updated: it has a new, higher change number (RN-COM-77)
      const levels = new LevelsTestApi().givenTheLevelChanges(
        LevelMother.change(8n, 'fit-hex-001'),
      );

      // Act
      await levels.whenTheAppDownloadsAfter(1n);

      // Assert
      levels.thenTheLevelsAre('fit-hex-001');
    });
  });

  describe('RN-COM-75 · topologies', () => {
    it('should_ask_for_the_topology_and_any_when_the_variant_is_hexa_sort', async () => {
      // Arrange
      const levels = new LevelsTestApi();

      // Act
      await levels.whenTheAppDownloads({ gameId: 'hexa-sort', topology: 'square' });

      // Assert
      levels.thenTheStoreWasAskedForTheTopologies('square', 'any');
    });

    it('should_return_a_sort_level_of_topology_any_when_the_app_asks_for_a_topology', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenTheLevelChanges(
        LevelMother.change(1n, 'sort-any-001'),
        LevelMother.change(2n, 'sort-hex-001'),
        LevelMother.change(3n, 'sort-square-001'),
      );

      // Act
      await levels.whenTheAppDownloads({ gameId: 'hexa-sort', topology: 'hex' });

      // Assert
      levels.thenTheLevelsAre('sort-any-001', 'sort-hex-001');
    });

    it('should_ask_only_for_the_topology_when_the_variant_is_hexa_fit', async () => {
      // Arrange
      const levels = new LevelsTestApi();

      // Act
      await levels.whenTheAppDownloads({ gameId: 'hexa-fit', topology: 'square' });

      // Assert
      levels.thenTheStoreWasAskedForTheTopologies('square');
    });
  });

  describe('D-261 · a fifth variant with levels is registered without changing the code (api #93)', () => {
    it('should_return_the_levels_of_topology_any_when_the_strategy_of_the_new_variant_accepts_them', async () => {
      // Arrange
      const levels = new LevelsTestApi()
        .givenAFifthVariant()
        .givenTheLevelChanges(
          LevelMother.change(1n, 'fifth-any-001'),
          LevelMother.change(2n, 'fifth-tri-001'),
          LevelMother.change(3n, 'fifth-hex-001'),
        );

      // Act
      await levels.whenTheAppDownloads({ gameId: FIFTH_LEVEL_GAME_ID, topology: 'tri' });

      // Assert
      levels.thenTheLevelsAre('fifth-any-001', 'fifth-tri-001');
      levels.thenTheStoreWasAskedForTheTopologies('tri', 'any');
    });
  });

  describe('paging', () => {
    it('should_return_at_most_the_limit_and_the_cursor_of_the_last_one_when_there_are_more_levels', async () => {
      // Arrange
      const levels = new LevelsTestApi().givenTheLevelChanges(
        ...[1n, 2n, 3n, 4n, 5n].map((seq) => LevelMother.change(seq, `fit-hex-00${seq}`)),
      );

      // Act
      await levels.whenTheAppDownloadsPages(3, 2);

      // Assert: every level arrives once, in order, and the last page is short
      levels.thenTheLevelsAre(
        'fit-hex-001',
        'fit-hex-002',
        'fit-hex-003',
        'fit-hex-004',
        'fit-hex-005',
      );
      levels.thenTheLastPageHas(1);
    });
  });

  describe('invalid cursor', () => {
    it('should_reject_with_a_validation_error_in_cursor_when_the_cursor_is_not_one_of_the_server', async () => {
      // Arrange
      const levels = new LevelsTestApi();

      // Act
      await levels.whenTheAppDownloadsWithTheCursor('garbage');

      // Assert
      levels.thenItRejectsTheField('/cursor', 'invalid-value');
    });
  });
});
