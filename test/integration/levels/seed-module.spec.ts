import { afterAll, describe, it } from '@jest/globals';
import { LevelSeedTestApi } from '../../support/api/level-seed.test-api.js';

describe('D-61 · SeedModule, the composition root of `dist/seed.js`', () => {
  afterAll(() => LevelSeedTestApi.close());

  it('should_publish_the_bundled_levels_when_the_seed_runs_with_its_real_wiring', async () => {
    // Arrange
    const seed = await LevelSeedTestApi.startWithTheSeedModule();

    // Act
    await seed.whenTheBundledLevelsArePublished();

    // Assert: the injection and the folder of the copy are the ones the image uses
    seed.thenTheSummaryIs({ created: 30, updated: 0, unchanged: 0 });
    await seed.thenTheNumberOfStoredLevelsIs(30);
  });
});
