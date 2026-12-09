import { afterAll, describe, it } from '@jest/globals';
import { LevelSeedTestApi } from '../../support/api/level-seed.test-api.js';

describe('D-61 · publishing the bundled levels (PostgreSQL)', () => {
  afterAll(() => LevelSeedTestApi.close());

  it('should_publish_the_25_levels_when_the_database_has_none', async () => {
    // Arrange
    const seed = await LevelSeedTestApi.start();

    // Act
    await seed.whenTheBundledLevelsArePublished();

    // Assert
    seed.thenTheSummaryIs({ created: 25, updated: 0, unchanged: 0 });
    await seed.thenTheNumberOfStoredLevelsIs(25);
  });

  it('should_let_the_sync_find_a_bundled_level_when_they_are_published (RN-COM-108)', async () => {
    // Arrange
    const seed = (await LevelSeedTestApi.start()).givenTheBundledLevelsWerePublished();

    // Act
    await seed.whenTheCatalogIsAskedFor('fit-hex-001', 'sort-any-001');

    // Assert
    seed.thenTheCatalogFound('fit-hex-001', 'sort-any-001');
  });

  it('should_change_nothing_when_it_runs_again', async () => {
    // Arrange
    const seed = (await LevelSeedTestApi.start()).givenTheBundledLevelsWerePublished();

    // Act
    await seed.whenTheBundledLevelsArePublished();

    // Assert: not even the place in the download order (`change_seq`) moves
    seed.thenTheSummaryIs({ created: 0, updated: 0, unchanged: 25 });
    await seed.thenTheStoredLevelsDidNotChange();
  });

  it('should_keep_a_newer_version_when_an_administrator_already_published_it (RN-COM-72)', async () => {
    // Arrange
    const seed = (await LevelSeedTestApi.start())
      .givenTheBundledLevelsWerePublished()
      .givenAnAdministratorPublishedTheVersion('fit-hex-001', 5);

    // Act
    await seed.whenTheBundledLevelsArePublished();

    // Assert
    seed.thenTheSummaryIs({ created: 0, updated: 0, unchanged: 25 });
    await seed.thenTheStoredVersionOf('fit-hex-001', 5);
  });
});
