import { describe, it } from '@jest/globals';
import { BundledLevelsTestApi } from '../../../support/api/bundled-levels.test-api.js';
import { LevelMother } from '../../../support/mothers/level.mother.js';

describe('D-61 · PublishBundledLevelsUseCase', () => {
  it('should_create_every_level_when_none_is_published', async () => {
    // Arrange
    const bundled = new BundledLevelsTestApi()
      .givenTheFile('hexa-fit/fit-hex-001.json', LevelMother.fit())
      .givenTheFile('hexa-sort/sort-any-001.json', LevelMother.sortOfAnyTopology());

    // Act
    await bundled.whenTheBundledLevelsArePublished();

    // Assert
    bundled.thenTheSummaryIs({ created: 2, updated: 0, unchanged: 0 });
    bundled.thenThePublishedLevelsAre('fit-hex-001', 'sort-any-001');
    bundled.thenTheStoredLevelIs(LevelMother.fit());
  });

  it('should_update_a_level_when_the_file_has_a_higher_version (RN-COM-72)', async () => {
    // Arrange
    const bundled = new BundledLevelsTestApi()
      .givenThePublishedLevel(LevelMother.fit({ version: 1 }))
      .givenTheFile('hexa-fit/fit-hex-001.json', LevelMother.fit({ version: 2 }));

    // Act
    await bundled.whenTheBundledLevelsArePublished();

    // Assert
    bundled.thenTheSummaryIs({ created: 0, updated: 1, unchanged: 0 });
    bundled.thenTheStoredVersionIs(2);
  });

  it('should_keep_the_stored_level_when_its_version_is_higher_than_the_file (RN-COM-72)', async () => {
    // Arrange: an administrator already published version 3 with LVL-02
    const bundled = new BundledLevelsTestApi()
      .givenThePublishedLevel(LevelMother.fit({ version: 3 }))
      .givenTheFile('hexa-fit/fit-hex-001.json', LevelMother.fit({ version: 1 }));

    // Act
    await bundled.whenTheBundledLevelsArePublished();

    // Assert
    bundled.thenTheSummaryIs({ created: 0, updated: 0, unchanged: 1 });
    bundled.thenTheStoredVersionIs(3);
  });

  it('should_leave_the_levels_as_they_are_when_it_runs_twice', async () => {
    // Arrange
    const bundled = new BundledLevelsTestApi()
      .givenTheFile('hexa-fit/fit-hex-001.json', LevelMother.fit())
      .givenTheFile('hexa-sort/sort-any-001.json', LevelMother.sortOfAnyTopology())
      .givenAnEarlierStartPublishedThem();

    // Act
    await bundled.whenTheBundledLevelsArePublished();

    // Assert
    bundled.thenTheSummaryIs({ created: 0, updated: 0, unchanged: 2 });
    bundled.thenNothingChanged();
  });

  it('should_publish_nothing_and_name_the_file_when_one_level_is_not_valid (RN-COM-71)', async () => {
    // Arrange: the second level breaks the schema
    const bundled = new BundledLevelsTestApi()
      .givenTheFile('hexa-fit/fit-hex-001.json', LevelMother.fit())
      .givenTheFile('hexa-sort/sort-any-001.json', LevelMother.sortOfAnyTopology({ order: 0 }));

    // Act
    await bundled.whenTheBundledLevelsArePublished();

    // Assert
    bundled.thenItRejectsTheCopyNaming('hexa-sort/sort-any-001.json');
    bundled.thenNothingIsPublished();
  });

  it('should_publish_nothing_when_two_files_declare_the_same_level', async () => {
    // Arrange
    const bundled = new BundledLevelsTestApi()
      .givenTheFile('hexa-fit/fit-hex-001.json', LevelMother.fit())
      .givenTheFile('hexa-fit/fit-hex-001-copy.json', LevelMother.fit());

    // Act
    await bundled.whenTheBundledLevelsArePublished();

    // Assert
    bundled.thenItRejectsTheCopyWith('hexa-fit/fit-hex-001-copy.json#/id', 'duplicate-id');
    bundled.thenNothingIsPublished();
  });

  it('should_publish_nothing_when_there_are_no_files', async () => {
    // Arrange: a copy that did not reach the image must stop the start, not pass silently
    const bundled = new BundledLevelsTestApi();

    // Act
    await bundled.whenTheBundledLevelsArePublished();

    // Assert
    bundled.thenItRejectsTheCopyWith('', 'no-bundled-levels');
  });
});
