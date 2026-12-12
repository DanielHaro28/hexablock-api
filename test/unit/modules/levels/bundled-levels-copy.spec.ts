import { describe, it } from '@jest/globals';
import { BundledLevelFilesTestApi } from '../../../support/api/bundled-level-files.test-api.js';

/**
 * The content of the copy, not the reader: a level that the app accepts but the API would reject must fail here,
 * in the unit tests, and not when the container starts on EC2.
 */
describe('D-61 · the copy of the levels bundled in the app', () => {
  it('should_pass_the_rules_of_LVL-02_when_every_bundled_level_is_validated', async () => {
    // Arrange
    const copy = new BundledLevelFilesTestApi().givenTheCopyBundledInTheApp();

    // Act
    await copy.whenEveryLevelOfTheCopyIsValidated();

    // Assert: the 33 levels of D-61, each with its own id
    copy.thenTheValidLevelsAre(33);
    copy.thenEachLevelHasItsOwnId();
  });
});
