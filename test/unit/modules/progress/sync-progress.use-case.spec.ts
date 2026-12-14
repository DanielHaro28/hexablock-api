import { describe, it } from '@jest/globals';
import {
  ImplausibleResultError,
  ValidationError,
} from '../../../../src/common/domain/domain-error.js';
import { ProgressTestApi } from '../../../support/api/progress.test-api.js';
import type {
  FitAttempt,
  LevelsSection,
} from '../../../../src/modules/progress/domain/progress.js';
import { BestAttemptMother } from '../../../support/mothers/best-attempt.mother.js';
import { FIFTH_GAME_ID, FIFTH_SCORE_CAP } from '../../../support/fifth-variant-strategy.js';
import { ProgressMother } from '../../../support/mothers/progress.mother.js';

describe('API-03 · SyncProgressUseCase', () => {
  describe('E-COM-2 · consolidating what was sent with what is stored (RN-COM-83, 84)', () => {
    it('should_store_the_consolidated_progress_when_the_device_sends_to_a_server_that_has_other_progress', async () => {
      // Arrange
      const progress = new ProgressTestApi().givenTheStoredProgressOf(
        'user-1',
        ProgressMother.server(),
      );

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.device());

      // Assert
      progress.thenTheStoredProgressIs('user-1', ProgressMother.consolidated());
    });

    it('should_answer_the_consolidated_value_of_what_was_sent_when_the_device_sends_all_its_levels', async () => {
      // Arrange
      const progress = new ProgressTestApi().givenTheStoredProgressOf(
        'user-1',
        ProgressMother.server(),
      );

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.device());

      // Assert: the three levels of the device, consolidated; fit-hex-004 was not sent, so it is not answered
      progress.thenTheAnswerIs(
        ProgressMother.withoutLevel(ProgressMother.consolidated(), 'fit-hex-004'),
      );
    });

    it('should_not_change_anything_when_the_same_progress_is_sent_twice', async () => {
      // Arrange
      const progress = new ProgressTestApi()
        .givenTheStoredProgressOf('user-1', ProgressMother.server())
        .givenTheUserAlreadySynced('user-1', ProgressMother.device());

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.device());

      // Assert (RN-COM-84)
      progress.thenTheSyncChangedNothing();
    });

    it('should_answer_only_the_level_that_was_sent_and_keep_the_rest_when_only_a_changed_level_is_sent (D-49)', async () => {
      // Arrange
      const progress = new ProgressTestApi().givenTheStoredProgressOf(
        'user-1',
        ProgressMother.consolidated(),
      );

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.changedLevel());

      // Assert
      progress.thenTheAnswerHasOnlyTheLevels('fit-hex-003');
      progress.thenTheStoredProgressIs('user-1', ProgressMother.consolidated());
    });

    it('should_store_what_was_sent_when_the_user_has_no_progress_yet', async () => {
      // Arrange
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.device());

      // Assert
      progress.thenTheAnswerIs(ProgressMother.device());
      progress.thenTheStoredProgressIs('user-1', ProgressMother.device());
    });

    it('should_keep_the_better_stored_attempt_and_not_lower_it_when_the_device_sends_a_worse_one', async () => {
      // Arrange: the server has 3 stars in fit-hex-001, the device only 2
      const progress = new ProgressTestApi().givenTheStoredProgressOf(
        'user-1',
        ProgressMother.server(),
      );

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.device());

      // Assert
      progress.thenTheAnsweredStarsOf('fit-hex-001', 3);
    });
  });

  describe('best attempts', () => {
    it('should_store_one_best_attempt_per_level_with_the_consolidated_values_when_a_sync_succeeds', async () => {
      // Arrange
      const progress = new ProgressTestApi().givenTheStoredProgressOf(
        'user-1',
        ProgressMother.server(),
      );

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.device());

      // Assert: the three levels that were sent, with the values that won
      progress.thenTheBestAttemptsAreOfTheLevels('fit-hex-001', 'fit-hex-002', 'fit-hex-003');
      progress.thenTheBestAttemptOf(
        'fit-hex-001',
        BestAttemptMother.saved({
          stars: 3,
          timeMs: 38000,
          moves: 3,
          achievedAt: '2026-11-09T20:00:00Z',
        }),
      );
    });

    it('should_store_the_record_with_an_empty_level_id_when_the_variant_has_no_levels', async () => {
      // Arrange
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.linesExample());

      // Assert
      progress.thenTheNumberOfBestAttemptsIs(2);
      progress.thenABestAttemptIs(
        BestAttemptMother.savedRecord({ score: 1240, achievedAt: '2026-11-12T18:30:00Z' }),
      );
    });

    it('should_not_duplicate_the_best_attempts_when_the_same_progress_is_sent_twice', async () => {
      // Arrange
      const progress = new ProgressTestApi().givenTheUserAlreadySynced(
        'user-1',
        ProgressMother.device(),
      );

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.device());

      // Assert
      progress.thenTheNumberOfBestAttemptsIs(3);
    });
  });

  describe('RN-COM-116 · the results without powers are synced apart', () => {
    it('should_save_the_best_attempt_without_powers_apart_when_a_better_attempt_used_powers', async () => {
      // Arrange: everything stored in E-COM-2 was reached without powers
      const progress = new ProgressTestApi().givenTheStoredProgressOf(
        'user-1',
        ProgressMother.consolidated(),
      );

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.withPowers());

      // Assert: 25 s with powers for the progress, 28 s without them for the ranking
      progress.thenTheBestAttemptOf(
        'fit-hex-002',
        BestAttemptMother.saved({
          levelId: 'fit-hex-002',
          timeMs: 25000,
          achievedAt: '2026-11-10T15:00:00Z',
          ranked: { stars: 3, timeMs: 28000, moves: 3, achievedAt: '2026-11-09T20:10:00Z' },
        }),
      );
    });

    it('should_save_a_best_attempt_without_a_result_without_powers_when_the_level_was_completed_only_with_powers', async () => {
      // Arrange
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.withPowers());

      // Assert (RN-COM-100: the ranking of fit-hex-003 will not show it)
      progress.thenTheBestAttemptOf(
        'fit-hex-003',
        BestAttemptMother.saved({
          levelId: 'fit-hex-003',
          stars: 3,
          timeMs: 55000,
          moves: 4,
          achievedAt: '2026-11-10T15:20:00Z',
          ranked: null,
        }),
      );
    });

    it('should_save_the_record_without_powers_apart_when_the_record_used_powers', async () => {
      // Arrange
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.linesWithPowers());

      // Assert
      progress.thenABestAttemptIs(
        BestAttemptMother.savedRecord({
          score: 9000,
          achievedAt: '2026-11-14T18:00:00Z',
          ranked: { score: 7500, achievedAt: '2026-11-12T18:30:00Z' },
        }),
      );
    });

    it('should_take_the_results_as_without_powers_when_the_app_does_not_send_them_apart', async () => {
      // Arrange: an app without powers sends a section without `ranked`
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.record({ score: 1240 }));

      // Assert: the record is also the record without powers, and the answer is the one an old app reads
      progress.thenABestAttemptIs(
        BestAttemptMother.savedRecord({ score: 1240, achievedAt: '2026-11-10T14:12:00Z' }),
      );
      progress.thenTheAnswerIs(ProgressMother.record({ score: 1240 }));
    });

    it('should_answer_the_results_without_powers_of_only_the_levels_that_were_sent', async () => {
      // Arrange: fit-hex-001 and fit-hex-004 are stored too, but not sent
      const progress = new ProgressTestApi().givenTheStoredProgressOf(
        'user-1',
        ProgressMother.consolidated(),
      );

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.withPowers());

      // Assert
      const stored = ProgressMother.consolidated().sections['hex'] as LevelsSection;
      progress.thenTheAnsweredResultsWithoutPowersAre({
        'fit-hex-002': stored.levels['fit-hex-002'] as FitAttempt,
        'fit-hex-003': stored.levels['fit-hex-003'] as FitAttempt,
      });
    });

    it('should_reject_with_validation_failed_and_save_nothing_when_a_level_without_powers_is_not_completed', async () => {
      // Arrange
      const progress = new ProgressTestApi();

      // Act: fit-hex-002 has a result without powers but is not among the levels
      await progress.whenTheUserSyncs(
        'user-1',
        ProgressMother.fitWithPowers({ 'fit-hex-001': {} }, { 'fit-hex-002': {} }),
      );

      // Assert
      progress.thenItIsRejectedWith(ValidationError);
      progress.thenTheErrorsAre({
        pointer: '/sections/hex/ranked/levels/fit-hex-002',
        code: 'rn-com-116',
      });
      progress.thenTheSyncNeverStarted();
    });

    it('should_reject_with_implausible_result_when_a_result_without_powers_cannot_happen (RN-COM-108)', async () => {
      // Arrange
      const progress = new ProgressTestApi();

      // Act: a record without powers above the cap of Hexa Lines
      await progress.whenTheUserSyncs(
        'user-1',
        ProgressMother.recordWithPowers({
          ranked: { score: 99_999_999, achievedAt: '2026-11-10T14:12:00Z' },
        }),
      );

      // Assert
      progress.thenItIsRejectedWith(ImplausibleResultError);
      progress.thenThereIsNoStoredProgress();
    });
  });

  describe('RN-COM-83, 100, 108, 116 · coherence of ranked vs general results', () => {
    it.each([
      [
        'hexa-lines with higher ranked score',
        ProgressMother.recordWithPowers({
          gameId: 'hexa-lines',
          score: 100,
          achievedAt: '2026-11-10T14:12:00Z',
          ranked: { score: 5000, achievedAt: '2026-11-10T14:12:00Z' },
        }),
        '/sections/hex/ranked/best',
      ],
      [
        'hexa-lines with tied score and earlier ranked achievedAt',
        ProgressMother.recordWithPowers({
          gameId: 'hexa-lines',
          score: 500,
          achievedAt: '2026-11-10T14:12:00Z',
          ranked: { score: 500, achievedAt: '2026-11-10T14:11:00Z' },
        }),
        '/sections/hex/ranked/best',
      ],
      [
        'hexa-merge with higher ranked score',
        ProgressMother.recordWithPowers({
          gameId: 'hexa-merge',
          score: 100,
          achievedAt: '2026-11-10T14:12:00Z',
          ranked: { score: 5000, achievedAt: '2026-11-10T14:12:00Z' },
        }),
        '/sections/hex/ranked/best',
      ],
      [
        'hexa-merge with tied score and earlier ranked achievedAt',
        ProgressMother.recordWithPowers({
          gameId: 'hexa-merge',
          score: 500,
          achievedAt: '2026-11-10T14:12:00Z',
          ranked: { score: 500, achievedAt: '2026-11-10T14:11:00Z' },
        }),
        '/sections/hex/ranked/best',
      ],
      [
        'hexa-fit with more ranked stars',
        ProgressMother.fitWithPowers(
          { 'fit-hex-001': { stars: 2, timeMs: 20000, moves: 3 } },
          { 'fit-hex-001': { stars: 3, timeMs: 30000, moves: 5 } },
        ),
        '/sections/hex/ranked/levels/fit-hex-001',
      ],
      [
        'hexa-fit with tied stars and faster ranked timeMs',
        ProgressMother.fitWithPowers(
          { 'fit-hex-001': { stars: 3, timeMs: 30000, moves: 3 } },
          { 'fit-hex-001': { stars: 3, timeMs: 25000, moves: 5 } },
        ),
        '/sections/hex/ranked/levels/fit-hex-001',
      ],
      [
        'hexa-fit with tied stars and timeMs and fewer ranked moves',
        ProgressMother.fitWithPowers(
          { 'fit-hex-001': { stars: 3, timeMs: 25000, moves: 4 } },
          { 'fit-hex-001': { stars: 3, timeMs: 25000, moves: 3 } },
        ),
        '/sections/hex/ranked/levels/fit-hex-001',
      ],
      [
        'hexa-fit with tied stars, timeMs, moves and earlier ranked achievedAt',
        ProgressMother.fitWithPowers(
          {
            'fit-hex-001': {
              stars: 3,
              timeMs: 25000,
              moves: 3,
              achievedAt: '2026-11-10T14:12:00Z',
            },
          },
          {
            'fit-hex-001': {
              stars: 3,
              timeMs: 25000,
              moves: 3,
              achievedAt: '2026-11-10T14:11:00Z',
            },
          },
        ),
        '/sections/hex/ranked/levels/fit-hex-001',
      ],
      [
        'hexa-sort with fewer ranked moves',
        ProgressMother.sortWithPowers(
          { 'sort-hex-001': { moves: 8, score: 500 } },
          { 'sort-hex-001': { moves: 6, score: 100 } },
        ),
        '/sections/hex/ranked/levels/sort-hex-001',
      ],
      [
        'hexa-sort with tied moves and higher ranked score',
        ProgressMother.sortWithPowers(
          { 'sort-hex-001': { moves: 6, score: 100 } },
          { 'sort-hex-001': { moves: 6, score: 200 } },
        ),
        '/sections/hex/ranked/levels/sort-hex-001',
      ],
      [
        'hexa-sort with tied moves and score and earlier ranked achievedAt',
        ProgressMother.sortWithPowers(
          { 'sort-hex-001': { moves: 6, score: 200, achievedAt: '2026-11-10T14:12:00Z' } },
          { 'sort-hex-001': { moves: 6, score: 200, achievedAt: '2026-11-10T14:11:00Z' } },
        ),
        '/sections/hex/ranked/levels/sort-hex-001',
      ],
    ])(
      'should_reject_with_validation_error_and_save_nothing_when_ranked_is_strictly_better_in_%s',
      async (_label, candidate, pointer) => {
        // Arrange
        const progress = new ProgressTestApi();

        // Act
        await progress.whenTheUserSyncs('user-1', candidate);

        // Assert
        progress.thenItIsRejectedWith(ValidationError);
        progress.thenAnErrorPointsTo(pointer);
        progress.thenTheSyncNeverStarted();
        progress.thenThereIsNoStoredProgress();
      },
    );

    it('should_accept_and_distinguish_empty_ranked_from_omitted_ranked_in_high_score', async () => {
      // Arrange
      const progress = new ProgressTestApi();
      const emptyRanked = ProgressMother.recordWithPowers({ score: 9000, ranked: null });

      // Act
      await progress.whenTheUserSyncs('user-1', emptyRanked);

      // Assert: empty ranked means no record without powers (null in best_attempts)
      progress.thenTheAnswerIs(emptyRanked);
      progress.thenABestAttemptIs(
        BestAttemptMother.savedRecord({
          score: 9000,
          achievedAt: '2026-11-10T14:12:00Z',
          ranked: null,
        }),
      );
    });

    it('should_accept_and_distinguish_empty_ranked_levels_from_omitted_ranked_in_levels', async () => {
      // Arrange
      const progress = new ProgressTestApi();
      const emptyRanked = ProgressMother.fitWithPowers({ 'fit-hex-001': {} }, {});

      // Act
      await progress.whenTheUserSyncs('user-1', emptyRanked);

      // Assert: empty ranked.levels means completed only with powers (null in best_attempts)
      progress.thenTheAnswerIs(emptyRanked);
      progress.thenTheBestAttemptOf(
        'fit-hex-001',
        BestAttemptMother.saved({
          levelId: 'fit-hex-001',
          stars: 3,
          timeMs: 1,
          moves: 1,
          achievedAt: '2026-11-10T14:12:00Z',
          ranked: null,
        }),
      );
    });

    it.each([
      ['Z vs .000Z', '2026-11-12T18:30:00Z', '2026-11-12T18:30:00.000Z'],
      ['.000Z vs Z', '2026-11-12T18:30:00.000Z', '2026-11-12T18:30:00Z'],
    ])(
      'should_accept_when_best_and_ranked_tie_with_different_iso_timestamp_formats (%s)',
      async (_label, bestAt, rankedAt) => {
        // Arrange
        const progress = new ProgressTestApi();
        const tied = ProgressMother.recordWithPowers({
          gameId: 'hexa-lines',
          score: 100,
          achievedAt: bestAt,
          ranked: { score: 100, achievedAt: rankedAt },
        });

        // Act
        await progress.whenTheUserSyncs('user-1', tied);

        // Assert
        progress.thenTheAnswerIs(tied);
      },
    );
  });

  describe('SEC-API-01 · the user is the one it was given', () => {
    it('should_lock_and_store_only_the_progress_of_the_user_it_was_given_when_two_users_sync', async () => {
      // Arrange
      const progress = new ProgressTestApi().givenTheUserAlreadySynced(
        'user-1',
        ProgressMother.device(),
      );

      // Act
      await progress.whenTheUserSyncs('user-2', ProgressMother.server());

      // Assert
      progress.thenTheLockedProgressWas(
        { userId: 'user-1', gameId: 'hexa-fit' },
        { userId: 'user-2', gameId: 'hexa-fit' },
      );
      progress.thenTheStoredProgressIs('user-1', ProgressMother.device());
      progress.thenTheStoredProgressIs('user-2', ProgressMother.server());
    });
  });

  describe('ARQ-04-API §3 step 1 · the shape of the body', () => {
    it('should_reject_with_the_errors_of_the_schema_and_do_nothing_when_the_body_breaks_the_update_schema', async () => {
      // Arrange
      const progress = new ProgressTestApi().givenTheBodyBreaksTheUpdateSchema({
        pointer: '/sections',
        code: 'required',
      });

      // Act
      await progress.whenTheUserSendsTheBody('user-1', 'hexa-fit', {});

      // Assert
      progress.thenItIsRejectedWith(ValidationError);
      progress.thenTheErrorsAre({ pointer: '/sections', code: 'required' });
      progress.thenTheSyncNeverStarted();
    });

    it('should_check_the_shape_against_the_variant_of_the_route_when_the_body_is_valid', async () => {
      // Arrange
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSendsTheBody('user-1', 'hexa-sort', { sections: {} });

      // Assert
      progress.thenTheShapeCheckedWas(ProgressMother.empty('hexa-sort'));
    });

    it('should_reject_when_the_sections_do_not_have_the_shape_of_the_variant_of_the_route', async () => {
      // Arrange: Fit levels sent to the route of Hexa Lines
      const progress = new ProgressTestApi().givenTheSectionsDoNotFitTheVariant({
        pointer: '/sections/hex/kind',
        code: 'invalid-value',
      });

      // Act
      await progress.whenTheUserSendsTheBody('user-1', 'hexa-lines', {
        sections: ProgressMother.device().sections,
      });

      // Assert
      progress.thenItIsRejectedWith(ValidationError);
      progress.thenTheSyncNeverStarted();
    });

    it('should_not_check_the_variant_shape_when_the_update_schema_already_failed', async () => {
      // Arrange
      const progress = new ProgressTestApi().givenTheBodyBreaksTheUpdateSchema({
        pointer: '',
        code: 'invalid-type',
      });

      // Act
      await progress.whenTheUserSendsTheBody('user-1', 'hexa-fit', 7);

      // Assert: the body is not an object, so there are no sections to put in a progress
      progress.thenTheShapeOfTheVariantWasNotChecked();
    });
  });

  describe('RN-COM-108 · results that cannot happen', () => {
    it.each([
      ['stars out of range', 4],
      ['no stars', 0],
    ])(
      'should_reject_with_implausible_result_and_save_nothing_when_the_result_has_%s',
      async (_label, stars) => {
        // Arrange
        const progress = new ProgressTestApi();

        // Act
        await progress.whenTheUserSyncs(
          'user-1',
          ProgressMother.device({ 'fit-hex-001': { stars } }),
        );

        // Assert
        progress.thenItIsRejectedWith(ImplausibleResultError);
        progress.thenTheSyncNeverStarted();
        progress.thenThereIsNoStoredProgress();
      },
    );

    it('should_reject_when_the_result_is_dated_in_the_future', async () => {
      // Arrange: the clock says 12:00
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs(
        'user-1',
        ProgressMother.device({ 'fit-hex-002': { achievedAt: '2026-11-25T13:00:00Z' } }),
      );

      // Assert
      progress.thenItIsRejectedWith(ImplausibleResultError);
    });

    it('should_reject_when_the_score_is_above_the_cap_of_the_variant', async () => {
      // Arrange
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.record({ score: 99_999_999 }));

      // Assert
      progress.thenItIsRejectedWith(ImplausibleResultError);
    });

    it('should_reject_when_a_level_does_not_exist', async () => {
      // Arrange
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs(
        'user-1',
        ProgressMother.device({ 'fit-hex-777': { stars: 1 } }),
      );

      // Assert
      progress.thenItIsRejectedWith(ImplausibleResultError);
      progress.thenThereIsNoStoredProgress();
    });

    it('should_reject_when_a_level_belongs_to_another_variant', async () => {
      // Arrange: a Hexa Sort level among the Hexa Fit results (the shape check is a fake here)
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.fit({ 'sort-hex-001': {} }));

      // Assert
      progress.thenItIsRejectedWith(ImplausibleResultError);
    });

    it('should_reject_when_a_level_belongs_to_another_topology', async () => {
      // Arrange: fit-square-001 sent in the `hex` section
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs(
        'user-1',
        ProgressMother.fit({ 'fit-square-001': {} }, 'hex'),
      );

      // Assert
      progress.thenItIsRejectedWith(ImplausibleResultError);
    });

    it('should_accept_a_hexa_sort_level_of_topology_any_in_the_section_of_any_topology (RN-COM-75)', async () => {
      // Arrange
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs(
        'user-1',
        ProgressMother.sort({ 'sort-any-001': { moves: 6, score: 120 } }, 'square'),
      );

      // Assert
      progress.thenTheAnswerHasTheSection('square');
    });

    it('should_reject_a_hexa_fit_level_of_topology_any_when_it_is_sent_in_another_topology', async () => {
      // Arrange: the schema does not allow it, but a bad row in the catalog must not open the door (RN-COM-75)
      const progress = new ProgressTestApi().givenAPublishedLevel('fit-any-001', 'hexa-fit', 'any');

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.fit({ 'fit-any-001': {} }, 'hex'));

      // Assert
      progress.thenItIsRejectedWith(ImplausibleResultError);
    });

    it('should_ask_the_catalog_once_for_all_the_levels_when_the_body_has_several_sections', async () => {
      // Arrange
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.device());

      // Assert
      progress.thenTheCatalogWasAskedOnceFor('fit-hex-001', 'fit-hex-002', 'fit-hex-003');
    });

    it('should_not_ask_the_catalog_when_the_variant_has_no_levels', async () => {
      // Arrange
      const progress = new ProgressTestApi();

      // Act
      await progress.whenTheUserSyncs('user-1', ProgressMother.linesExample());

      // Assert
      progress.thenTheCatalogWasNotAsked();
    });
  });

  describe('D-261 · a fifth variant is registered without changing the use case (api #93)', () => {
    it('should_store_the_better_attempt_by_the_rule_of_the_new_variant_when_it_is_registered', async () => {
      // Arrange: the Sort rule would keep the 1 move; the fifth variant orders only by score
      const progress = new ProgressTestApi()
        .givenAFifthVariant()
        .givenTheUserAlreadySynced(
          'user-1',
          ProgressMother.fifthVariant({ 'fifth-any-001': { moves: 1, score: 10 } }),
        );

      // Act
      await progress.whenTheUserSyncs(
        'user-1',
        ProgressMother.fifthVariant({ 'fifth-any-001': { moves: 9, score: 20 } }),
      );

      // Assert
      progress.thenTheStoredProgressIs(
        'user-1',
        ProgressMother.fifthVariant({ 'fifth-any-001': { moves: 9, score: 20 } }),
      );
    });

    it('should_reject_and_save_nothing_when_the_score_is_above_the_cap_of_the_new_variant', async () => {
      // Arrange
      const progress = new ProgressTestApi().givenAFifthVariant();

      // Act
      await progress.whenTheUserSyncs(
        'user-1',
        ProgressMother.fifthVariant({ 'fifth-any-001': { score: FIFTH_SCORE_CAP + 1 } }),
      );

      // Assert
      progress.thenItIsRejectedWith(ImplausibleResultError);
      progress.thenTheSyncNeverStarted();
    });

    it('should_accept_a_level_of_topology_any_in_another_section_when_the_new_variant_allows_it (RN-COM-75)', async () => {
      // Arrange
      const progress = new ProgressTestApi().givenAFifthVariant();

      // Act
      await progress.whenTheUserSyncs(
        'user-1',
        ProgressMother.fifthVariant({ 'fifth-any-001': {} }, 'square'),
      );

      // Assert
      progress.thenTheAnswerHasTheSection('square');
    });

    it('should_store_only_the_columns_of_the_new_variant_when_its_best_attempt_is_saved', async () => {
      // Arrange
      const progress = new ProgressTestApi().givenAFifthVariant();

      // Act
      await progress.whenTheUserSyncs(
        'user-1',
        ProgressMother.fifthVariant({
          'fifth-any-001': { moves: 7, score: 30, achievedAt: '2026-11-20T10:00:00Z' },
        }),
      );

      // Assert: the moves are not a column of the fifth variant, neither of the result without powers (RN-COM-116)
      progress.thenTheBestAttemptOf('fifth-any-001', {
        gameId: FIFTH_GAME_ID,
        topology: 'hex',
        levelId: 'fifth-any-001',
        score: 30,
        achievedAt: '2026-11-20T10:00:00Z',
        ranked: { score: 30, achievedAt: '2026-11-20T10:00:00Z' },
      });
    });
  });
});
