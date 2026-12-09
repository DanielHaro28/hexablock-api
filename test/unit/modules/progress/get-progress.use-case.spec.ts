import { describe, it } from '@jest/globals';
import { ProgressTestApi } from '../../../support/api/progress.test-api.js';
import { ProgressMother } from '../../../support/mothers/progress.mother.js';

describe('RN-COM-90 · GetProgressUseCase', () => {
  it('should_return_the_progress_of_every_variant_the_user_has_when_the_user_asks', async () => {
    // Arrange
    const lines = ProgressMother.record();
    const fit = ProgressMother.fit();
    const progress = new ProgressTestApi().givenTheStoredProgressOf('user-1', lines, fit);

    // Act
    await progress.whenTheUserAsksForTheirProgress('user-1');

    // Assert
    progress.thenTheGamesAre(fit, lines);
  });

  it('should_return_an_empty_list_when_the_user_has_no_progress', async () => {
    // Arrange
    const progress = new ProgressTestApi();

    // Act
    await progress.whenTheUserAsksForTheirProgress('user-1');

    // Assert
    progress.thenTheUserGetsNoProgress();
  });

  describe('SEC-API-01 · the user comes from the token', () => {
    it('should_ask_the_repository_only_for_the_user_it_was_given_when_the_user_asks', async () => {
      // Arrange
      const lines = ProgressMother.record();
      const progress = new ProgressTestApi()
        .givenTheStoredProgressOf('user-1', lines)
        .givenTheStoredProgressOf('user-2', ProgressMother.fit());

      // Act
      await progress.whenTheUserAsksForTheirProgress('user-1');

      // Assert
      progress.thenOnlyTheProgressOfTheUserWasRead('user-1');
      progress.thenTheGamesAre(lines);
    });
  });
});
