import { afterAll, describe, it } from '@jest/globals';
import { ProgressStoreTestApi } from '../../support/api/progress-store.test-api.js';
import { ProgressMother } from '../../support/mothers/progress.mother.js';

const FIT = ProgressMother.fit({
  'fit-hex-001': { stars: 3, timeMs: 38000, moves: 3, achievedAt: '2026-11-09T20:00:00Z' },
});
const LINES = ProgressMother.record({ score: 1240, achievedAt: '2026-11-12T18:30:00Z' });

describe('RN-COM-90 · PrismaProgressRepository, reading (PostgreSQL)', () => {
  afterAll(() => ProgressStoreTestApi.close());

  it('should_return_the_progress_of_every_variant_ordered_by_variant_when_the_user_has_several', async () => {
    // Arrange
    const progress = (await ProgressStoreTestApi.start()).givenTheStoredProgressOf(
      'AnaP',
      LINES,
      FIT,
    );

    // Act
    await progress.whenTheProgressIsReadOf('AnaP');

    // Assert
    progress.thenTheGamesAre(FIT, LINES);
  });

  it('should_return_an_empty_list_when_the_user_has_no_progress', async () => {
    // Arrange
    const progress = (await ProgressStoreTestApi.start()).givenThePlayer('AnaP');

    // Act
    await progress.whenTheProgressIsReadOf('AnaP');

    // Assert
    progress.thenTheGamesAre();
  });

  it('should_not_return_the_progress_of_another_user_when_two_users_have_progress (SEC-API-01)', async () => {
    // Arrange
    const progress = (await ProgressStoreTestApi.start())
      .givenTheStoredProgressOf('AnaP', FIT)
      .givenTheStoredProgressOf('Luis', LINES);

    // Act
    await progress.whenTheProgressIsReadOf('AnaP');

    // Assert
    progress.thenTheGamesAre(FIT);
  });
});
