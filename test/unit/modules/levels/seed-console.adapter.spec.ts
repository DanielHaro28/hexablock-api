import { describe, it } from '@jest/globals';
import { SeedConsoleTestApi } from '../../../support/api/seed-console.test-api.js';

describe('D-61 · SeedConsoleAdapter', () => {
  it('should_invoke_the_decorated_use_case_and_log_the_summary_when_levels_are_published', async () => {
    // Arrange
    const seed = new SeedConsoleTestApi().givenThePublishReturns({
      created: 2,
      updated: 1,
      unchanged: 3,
    });

    // Act
    await seed.whenTheSeedRuns();

    // Assert
    seed.thenTheUseCaseRanOnce();
    seed.thenTheLoggedSummaryIs('Bundled levels: 2 created, 1 updated, 3 unchanged');
  });

  it('should_log_each_invalid_level_error_with_pointer_and_code_when_publishing_fails', async () => {
    // Arrange
    const seed = new SeedConsoleTestApi().givenThePublishFailsWithInvalidLevels([
      { pointer: 'hexa-fit/fit-hex-001.json#/order', code: 'invalid-type' },
      { pointer: 'hexa-sort/sort-any-001.json#/id', code: 'duplicate-id' },
    ]);

    // Act
    await seed.whenTheSeedRuns();

    // Assert
    seed.thenItFailsWithInvalidLevel();
    seed.thenTheLoggedErrorsAre(
      'invalid-type at hexa-fit/fit-hex-001.json#/order',
      'duplicate-id at hexa-sort/sort-any-001.json#/id',
      'Invalid level',
    );
  });
});
