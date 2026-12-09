import { afterEach, beforeEach, describe, it } from '@jest/globals';
import { LevelsHttpTestApi } from '../support/api/levels-http.test-api.js';
import { LevelMother } from '../support/mothers/level.mother.js';

describe('LVL-01 · GET /v1/levels (PostgreSQL)', () => {
  let levels: LevelsHttpTestApi;

  beforeEach(async () => {
    levels = await LevelsHttpTestApi.start();
  });

  afterEach(async () => {
    await levels.close();
  });

  describe('the first page', () => {
    it('should_answer_200_with_the_levels_and_a_cursor_when_there_is_no_cursor', async () => {
      // Arrange
      levels.givenThePublishedLevels(LevelMother.fit());

      // Act
      await levels.whenTheLevelsAreDownloaded('gameId=hexa-fit&topology=hex');

      // Assert
      levels.thenTheAnswerIs(200);
      levels.thenTheDownloadIs([LevelMother.fit()]);
      levels.thenTheCursorIsOpaque();
    });

    it('should_carry_the_version_the_topology_and_the_solution_when_a_level_is_delivered', async () => {
      // Arrange
      levels.givenThePublishedLevels(LevelMother.fit());

      // Act
      await levels.whenTheLevelsAreDownloaded('gameId=hexa-fit&topology=hex');

      // Assert (RN-COM-70, 75, 76: the app validates the solution it receives)
      levels.thenTheFirstLevelShows({ version: 1, topology: 'hex' });
      levels.thenTheFirstLevelCarriesItsSolution();
    });

    it('should_answer_an_empty_list_and_a_cursor_when_no_level_is_published', async () => {
      // Act
      await levels.whenTheLevelsAreDownloaded('gameId=hexa-fit&topology=hex');

      // Assert
      levels.thenTheAnswerIs(200);
      levels.thenTheDownloadIs([]);
      levels.thenTheCursorIsOpaque();
    });

    it('should_not_need_a_token_when_the_levels_are_requested', async () => {
      // Act
      await levels.whenTheLevelsAreDownloaded('gameId=hexa-fit&topology=hex');

      // Assert
      levels.thenTheAnswerIs(200);
    });
  });

  describe('RN-COM-77 · download by changes', () => {
    it('should_answer_an_empty_list_and_the_same_cursor_when_nothing_changed_since_the_cursor', async () => {
      // Arrange
      levels
        .givenThePublishedLevels(LevelMother.fit())
        .givenTheAppDownloaded('gameId=hexa-fit&topology=hex');

      // Act
      await levels.whenTheAppDownloadsAgain();

      // Assert
      levels.thenTheDownloadIs([]);
      levels.thenTheCursorIsTheSameAsBefore();
    });

    it('should_answer_only_the_new_level_when_one_is_published_after_the_cursor', async () => {
      // Arrange
      levels
        .givenThePublishedLevels(LevelMother.sortWithStacks())
        .givenTheAppDownloaded('gameId=hexa-sort&topology=hex')
        .givenThePublishedLevels(LevelMother.sortOfAnyTopology());

      // Act
      await levels.whenTheAppDownloadsAgain();

      // Assert
      levels.thenTheDownloadedIdsAre(['sort-any-001']);
      levels.thenTheCursorChanged();
    });

    it('should_answer_the_level_again_when_it_was_updated_after_the_cursor', async () => {
      // Arrange
      levels
        .givenThePublishedLevels(LevelMother.fit())
        .givenTheAppDownloaded('gameId=hexa-fit&topology=hex')
        .givenTheLevelChangedTo(LevelMother.fit({ version: 2 }));

      // Act
      await levels.whenTheAppDownloadsAgain();

      // Assert
      levels.thenTheDownloadHolds(1);
      levels.thenTheFirstLevelShows({ id: 'fit-hex-001', version: 2 });
    });

    it('should_deliver_every_level_once_when_the_pages_are_followed_with_limit_1', async () => {
      // Arrange
      levels.givenThePublishedLevels(LevelMother.sortWithStacks(), LevelMother.sortOfAnyTopology());

      // Act
      await levels.whenThePagesAreFollowed('gameId=hexa-sort&topology=hex&limit=1', 3);

      // Assert
      levels.thenThePagesDelivered(['sort-hex-007'], ['sort-any-001'], []);
    });
  });

  describe('RN-COM-75 · variant and topology', () => {
    it('should_answer_the_levels_of_topology_any_when_a_hexa_sort_topology_is_asked', async () => {
      // Arrange
      levels.givenThePublishedLevels(
        LevelMother.sortWithStacks(),
        LevelMother.sortOfAnyTopology(),
        LevelMother.fit(),
      );

      // Act
      await levels.whenTheLevelsAreDownloaded('gameId=hexa-sort&topology=square');

      // Assert: only the level that is valid for any topology
      levels.thenTheDownloadedIdsAre(['sort-any-001']);
    });

    it('should_not_answer_levels_of_another_variant_or_topology_when_hexa_fit_hex_is_asked', async () => {
      // Arrange
      levels.givenThePublishedLevels(LevelMother.fit(), LevelMother.sortWithStacks());

      // Act
      await levels.whenTheLevelsAreDownloaded('gameId=hexa-fit&topology=square');

      // Assert
      levels.thenTheDownloadIs([]);
    });
  });

  describe('400 · invalid query', () => {
    it.each([
      ['no gameId', 'topology=hex', '/gameId'],
      ['no topology', 'gameId=hexa-fit', '/topology'],
      ['an unknown gameId', 'gameId=hexa-lines&topology=hex', '/gameId'],
      [
        'a topology that levels do not use as a filter (any)',
        'gameId=hexa-sort&topology=any',
        '/topology',
      ],
      ['limit 0', 'gameId=hexa-fit&topology=hex&limit=0', '/limit'],
      ['limit 101', 'gameId=hexa-fit&topology=hex&limit=101', '/limit'],
      ['a limit that is not a number', 'gameId=hexa-fit&topology=hex&limit=abc', '/limit'],
      [
        'a cursor with forbidden characters',
        'gameId=hexa-fit&topology=hex&cursor=a%20b!',
        '/cursor',
      ],
      [
        'a cursor the server did not issue',
        'gameId=hexa-fit&topology=hex&cursor=garbage',
        '/cursor',
      ],
      ['a parameter that does not exist', 'gameId=hexa-fit&topology=hex&order=desc', '/order'],
    ])('should_answer_400_with_the_field_when_the_query_has_%s', async (_label, query, pointer) => {
      // Act
      await levels.whenTheLevelsAreDownloaded(query);

      // Assert
      levels.thenTheAnswerIs(400);
      levels.thenTheErrorNamesTheField(pointer);
    });
  });

  describe('RN-COM-73, 74 · levels are never deleted', () => {
    it('should_answer_404_and_keep_the_level_when_a_delete_is_attempted', async () => {
      // Arrange
      levels.givenThePublishedLevels(LevelMother.fit());

      // Act
      await levels.whenSomeoneDeletes('fit-hex-001');

      // Assert
      levels.thenTheAnswerIs(404);
      await levels.thenTheStoredLevelsAre(1);
    });
  });
});
