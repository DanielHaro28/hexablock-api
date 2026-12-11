import { afterAll, describe, it } from '@jest/globals';
import { ProgressTransactionsTestApi } from '../../support/api/progress-transactions.test-api.js';
import { BestAttemptMother } from '../../support/mothers/best-attempt.mother.js';
import { ProgressMother } from '../../support/mothers/progress.mother.js';

describe('ARQ-04-API §3 · PrismaTransactionRunner (PostgreSQL)', () => {
  afterAll(() => ProgressTransactionsTestApi.close());

  it('should_lock_a_row_that_does_not_exist_yet_and_answer_nothing_when_the_user_has_no_progress', async () => {
    // Arrange
    const transactions = await ProgressTransactionsTestApi.start();

    // Act
    await transactions.whenTheProgressIsLocked('hexa-fit');

    // Assert
    transactions.thenTheLockAnsweredNothing();
  });

  it('should_store_the_progress_and_read_it_back_when_the_work_ends_well', async () => {
    // Arrange
    const transactions = await ProgressTransactionsTestApi.start();

    // Act
    await transactions.whenTheProgressIsSaved(ProgressMother.fitWithLevels('fit-hex-001'));

    // Assert
    await transactions.thenTheStoredProgressIs(ProgressMother.fitWithLevels('fit-hex-001'));
  });

  it('should_replace_the_stored_progress_when_it_is_saved_again', async () => {
    // Arrange
    const transactions = (await ProgressTransactionsTestApi.start()).givenTheSavedProgress(
      ProgressMother.fitWithLevels('fit-hex-001'),
    );

    // Act
    await transactions.whenTheProgressIsSaved(
      ProgressMother.fitWithLevels('fit-hex-001', 'fit-hex-002'),
    );

    // Assert
    await transactions.thenTheNumberOfStoredProgressRowsIs(1);
    await transactions.thenTheStoredLevelsAre('fit-hex-001', 'fit-hex-002');
  });

  it('should_store_nothing_when_the_work_fails_after_saving', async () => {
    // Arrange
    const transactions = await ProgressTransactionsTestApi.start();

    // Act
    await transactions.whenTheWorkFailsAfterSaving(
      ProgressMother.fitWithLevels('fit-hex-001'),
      BestAttemptMother.saved(),
      'the work failed',
    );

    // Assert: neither the progress nor the best attempt nor the row that the lock created stays
    transactions.thenItFailedWith('the work failed');
    await transactions.thenNothingIsStored();
  });

  describe('best attempts', () => {
    it('should_store_one_row_per_user_variant_topology_and_level_when_attempts_are_saved', async () => {
      // Arrange
      const transactions = await ProgressTransactionsTestApi.start();

      // Act
      await transactions.whenTheBestAttemptsAreSaved(
        BestAttemptMother.saved(),
        BestAttemptMother.saved({ levelId: 'fit-hex-002', stars: 2 }),
      );

      // Assert
      await transactions.thenTheStoredBestAttemptsAre(
        ['fit-hex-001', 3, null],
        ['fit-hex-002', 2, null],
      );
    });

    it('should_replace_the_row_and_not_add_one_when_the_same_level_is_saved_again', async () => {
      // Arrange
      const transactions = (await ProgressTransactionsTestApi.start()).givenTheSavedBestAttempts(
        BestAttemptMother.saved(),
      );

      // Act
      await transactions.whenTheBestAttemptsAreSaved(
        BestAttemptMother.saved({ stars: 1, moves: 9 }),
      );

      // Assert
      await transactions.thenTheOnlyStoredBestAttemptHas({ stars: 1, moves: 9 });
    });

    it('should_store_every_level_and_replace_only_the_ones_sent_when_a_sync_saves_several_levels_at_once', async () => {
      // Arrange: two levels are stored; the sync sends a new result of one of them and two new levels
      const transactions = (await ProgressTransactionsTestApi.start()).givenTheSavedBestAttempts(
        BestAttemptMother.saved({ levelId: 'fit-hex-001', stars: 2 }),
        BestAttemptMother.saved({ levelId: 'fit-hex-002', stars: 1 }),
      );

      // Act
      await transactions.whenTheBestAttemptsAreSaved(
        BestAttemptMother.saved({ levelId: 'fit-hex-001', stars: 3 }),
        BestAttemptMother.saved({ levelId: 'fit-hex-003', stars: 2 }),
        BestAttemptMother.saved({ levelId: 'fit-hex-004', stars: 1 }),
      );

      // Assert: fit-hex-002 was not sent and stays as it was
      await transactions.thenTheStoredBestAttemptsAre(
        ['fit-hex-001', 3, null],
        ['fit-hex-002', 1, null],
        ['fit-hex-003', 2, null],
        ['fit-hex-004', 1, null],
      );
    });

    it('should_store_nothing_and_not_fail_when_there_are_no_best_attempts_to_save', async () => {
      // Arrange
      const transactions = await ProgressTransactionsTestApi.start();

      // Act
      await transactions.whenTheBestAttemptsAreSaved();

      // Assert
      await transactions.thenTheNumberOfStoredBestAttemptsIs(0);
    });

    it('should_keep_the_last_one_and_not_fail_when_the_same_level_comes_twice_in_one_save', async () => {
      // Arrange
      const transactions = await ProgressTransactionsTestApi.start();

      // Act: PostgreSQL refuses an ON CONFLICT DO UPDATE that touches a row twice in one statement
      await transactions.whenTheBestAttemptsAreSaved(
        BestAttemptMother.saved({ stars: 2 }),
        BestAttemptMother.saved({ stars: 3 }),
      );

      // Assert
      await transactions.thenTheOnlyStoredBestAttemptHas({ stars: 3 });
    });

    it('should_store_a_record_with_an_empty_level_id_and_a_score_when_the_variant_has_no_levels', async () => {
      // Arrange
      const transactions = await ProgressTransactionsTestApi.start();

      // Act
      await transactions.whenTheBestAttemptsAreSaved(
        BestAttemptMother.savedRecord({ score: 1240, achievedAt: '2026-11-12T18:30:00Z' }),
      );

      // Assert
      await transactions.thenTheStoredBestAttemptHas(
        { levelId: '', score: 1240, stars: null, moves: null },
        '2026-11-12T18:30:00.000Z',
      );
    });

    it('should_keep_the_rows_of_two_users_apart_when_both_save_the_same_level', async () => {
      // Arrange
      const transactions = (await ProgressTransactionsTestApi.start())
        .givenThePlayer('Luis')
        .givenTheSavedBestAttempts(BestAttemptMother.saved());

      // Act
      await transactions.whenTheBestAttemptsOfAreSaved(
        'Luis',
        BestAttemptMother.saved({ stars: 1 }),
      );

      // Assert
      await transactions.thenTheNumberOfStoredBestAttemptsIs(2);
    });
  });

  describe('RN-COM-116 · the result without powers of a best attempt', () => {
    it('should_store_the_result_without_powers_in_its_own_columns_when_it_differs_from_the_best_attempt', async () => {
      // Arrange
      const transactions = await ProgressTransactionsTestApi.start();

      // Act: 25 s with powers, 28 s without them
      await transactions.whenTheBestAttemptsAreSaved(
        BestAttemptMother.saved({
          timeMs: 25000,
          ranked: { stars: 2, timeMs: 28000, moves: 4, achievedAt: '2026-11-09T20:10:00Z' },
        }),
      );

      // Assert
      await transactions.thenTheOnlyStoredBestAttemptHas({
        stars: 3,
        timeMs: 25000,
        moves: 3,
        rankedStars: 2,
        rankedTimeMs: 28000,
        rankedMoves: 4,
        rankedScore: null,
        rankedAchievedAt: new Date('2026-11-09T20:10:00Z'),
      });
    });

    it('should_leave_the_result_without_powers_empty_when_the_level_was_completed_only_with_powers', async () => {
      // Arrange
      const transactions = await ProgressTransactionsTestApi.start();

      // Act
      await transactions.whenTheBestAttemptsAreSaved(BestAttemptMother.saved({ ranked: null }));

      // Assert
      await transactions.thenTheOnlyStoredBestAttemptHas({
        stars: 3,
        rankedStars: null,
        rankedTimeMs: null,
        rankedMoves: null,
        rankedScore: null,
        rankedAchievedAt: null,
      });
    });

    it('should_store_the_record_without_powers_of_a_variant_without_levels', async () => {
      // Arrange
      const transactions = await ProgressTransactionsTestApi.start();

      // Act
      await transactions.whenTheBestAttemptsAreSaved(
        BestAttemptMother.savedRecord({
          score: 9000,
          ranked: { score: 7500, achievedAt: '2026-11-12T18:30:00Z' },
        }),
      );

      // Assert
      await transactions.thenTheOnlyStoredBestAttemptHas({
        score: 9000,
        rankedScore: 7500,
        rankedStars: null,
        rankedAchievedAt: new Date('2026-11-12T18:30:00Z'),
      });
    });
  });

  describe('a user deleted while its token was still valid', () => {
    it('should_refuse_the_work_as_an_invalid_token_and_store_nothing_when_the_user_no_longer_exists', async () => {
      // Arrange
      const transactions = await ProgressTransactionsTestApi.start();

      // Act
      await transactions.whenAUserThatNoLongerExistsSaves(
        ProgressMother.fitWithLevels('fit-hex-001'),
        [BestAttemptMother.saved()],
      );

      // Assert
      transactions.thenItWasRefusedAsAnInvalidToken();
      await transactions.thenNothingIsStored();
    });

    it('should_refuse_the_work_as_an_invalid_token_when_only_best_attempts_of_a_user_that_no_longer_exists_are_saved', async () => {
      // Arrange
      const transactions = await ProgressTransactionsTestApi.start();

      // Act
      await transactions.whenAUserThatNoLongerExistsSaves(
        ProgressMother.fitWithLevels('fit-hex-001'),
        [BestAttemptMother.saved()],
        { lock: false },
      );

      // Assert
      transactions.thenItWasRefusedAsAnInvalidToken();
    });
  });

  describe('the lock of the row (FOR UPDATE)', () => {
    it('should_not_lose_any_level_when_several_syncs_of_the_same_user_run_at_once', async () => {
      // Arrange: eight syncs of the same user and variant, each adding a different level. Without the lock each
      // one reads the same stored progress and the last one to write erases the others
      const transactions = await ProgressTransactionsTestApi.start();
      const ids = Array.from({ length: 8 }, (_, index) => `fit-hex-00${index + 1}`);

      // Act
      await transactions.whenSyncsAddingOneLevelEachRunAtOnce(...ids);

      // Assert
      await transactions.thenTheStoredLevelsInAnyOrderAre(...ids);
    });

    it('should_not_fail_when_two_first_syncs_of_a_new_user_arrive_at_once', async () => {
      // Arrange
      const transactions = await ProgressTransactionsTestApi.start();

      // Act: no row exists, so there is nothing to lock until it is created without a clash
      await transactions.whenTwoFirstSyncsLockAtOnce('hexa-sort');

      // Assert
      transactions.thenBothEndedWell();
    });
  });
});
