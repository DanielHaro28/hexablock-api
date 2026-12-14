import { afterAll, beforeAll, beforeEach, describe, it } from '@jest/globals';
import type { GameProgress } from '../../src/modules/progress/domain/progress.js';
import { ProgressHttpTestApi } from '../support/api/progress-http.test-api.js';
import { ProgressMother } from '../support/mothers/progress.mother.js';
import { UserMother } from '../support/mothers/user.mother.js';

const ANA = UserMother.account();
const LUIS = UserMother.otherAccount();

/** The Hexa Fit levels of the hex topology the tests sync results of. */
const FIT_HEX_LEVELS = Array.from({ length: 8 }, (_, index) => `fit-hex-00${index + 1}`);

/** One valid progress per variant, for the flow of every `gameId` (ESTRATEGIA-PRUEBAS §3). */
const PROGRESS_BY_GAME: Readonly<Record<string, GameProgress>> = {
  'hexa-lines': ProgressMother.record({ score: 1240, achievedAt: '2026-11-12T18:30:00Z' }),
  'hexa-merge': ProgressMother.record({
    gameId: 'hexa-merge',
    topology: 'tri',
    score: 5120,
    achievedAt: '2026-11-14T08:00:00Z',
  }),
  'hexa-fit': ProgressMother.fit({ 'fit-square-001': {} }, 'square'),
  'hexa-sort': ProgressMother.joined(
    ProgressMother.sort({
      'sort-hex-007': { moves: 14, score: 900, achievedAt: '2026-11-15T09:00:00Z' },
    }),
    // A Hexa Sort level of topology `any` is played with any topology (RN-COM-75)
    ProgressMother.sort(
      { 'sort-any-001': { moves: 9, score: 400, achievedAt: '2026-11-15T09:30:00Z' } },
      'square',
    ),
  ),
};

const { bodyOf } = ProgressHttpTestApi;

describe('API-03 · PUT /v1/me/progress/{gameId} (PostgreSQL)', () => {
  let api: ProgressHttpTestApi;

  beforeAll(async () => {
    api = await ProgressHttpTestApi.start();
  });

  afterAll(async () => {
    await api.close();
  });

  beforeEach(async () => {
    await api.reset();
    await api.givenThePublishedLevels(
      ...FIT_HEX_LEVELS,
      'fit-square-001',
      'sort-hex-007',
      'sort-any-001',
    );
    await api.givenTheUsers(ANA, LUIS);
  });

  describe('E-COM-2 · the device syncs with a server that already has other results', () => {
    it('should_store_the_consolidated_progress_when_the_device_sends_all_its_levels', async () => {
      // Arrange
      await api.givenTheUserSynced(ANA, ProgressMother.server());

      // Act
      await api.whenTheUserSyncs(ANA, ProgressMother.device());

      // Assert
      await api.thenTheStoredProgressOf(ANA, ProgressMother.consolidated());
    });

    it('should_answer_the_consolidated_value_of_only_the_levels_that_were_sent', async () => {
      // Arrange
      await api.givenTheUserSynced(ANA, ProgressMother.server());

      // Act
      await api.whenTheUserSyncs(ANA, ProgressMother.device());

      // Assert: fit-hex-004 is stored but was not sent, so it is not in the answer
      api.thenTheAnswerIs(200);
      api.thenTheAnswerIsTheProgress(
        ProgressMother.withoutLevel(ProgressMother.consolidated(), 'fit-hex-004'),
      );
    });

    it('should_store_the_same_progress_when_the_server_and_the_device_sync_in_the_other_order', async () => {
      // Arrange
      await api.givenTheUserSynced(ANA, ProgressMother.device());

      // Act
      await api.whenTheUserSyncs(ANA, ProgressMother.server());

      // Assert
      await api.thenTheStoredProgressOf(ANA, ProgressMother.consolidated());
    });

    it('should_keep_the_stored_progress_when_the_same_request_is_repeated', async () => {
      // Arrange
      await api.givenTheUserSynced(ANA, ProgressMother.server());
      await api.givenTheUserSynced(ANA, ProgressMother.device());

      // Act: the app did not get the answer and sends again (RN-COM-84)
      await api.whenTheUserSyncs(ANA, ProgressMother.device());

      // Assert
      api.thenTheAnswerIs(200);
      await api.thenTheStoredProgressOf(ANA, ProgressMother.consolidated());
    });

    it('should_add_one_level_when_the_body_has_only_the_level_that_changed', async () => {
      // Arrange
      await api.givenTheUserSynced(ANA, ProgressMother.server());

      // Act: the example of the contract, only fit-hex-003
      await api.whenTheUserSyncs(ANA, ProgressMother.changedLevel());

      // Assert
      api.thenTheAnswerIs(200);
      await api.thenTheStoredProgressOf(ANA, ProgressMother.consolidated());
    });
  });

  describe('API-03 · the flow of every variant', () => {
    it.each(Object.keys(PROGRESS_BY_GAME))(
      'should_read_back_what_was_synced_when_the_variant_is_%s',
      async (gameId) => {
        // Arrange
        const progress = PROGRESS_BY_GAME[gameId] as GameProgress;

        // Act
        await api.whenTheUserSyncs(ANA, progress);

        // Assert
        api.thenTheAnswerIs(200);
        api.thenTheAnswerIsTheProgress(progress);
        await api.thenTheStoredProgressOf(ANA, progress);
      },
    );

    it('should_store_one_best_attempt_per_level_when_a_variant_has_levels', async () => {
      // Act
      await api.whenTheUserSyncs(ANA, PROGRESS_BY_GAME['hexa-sort'] as GameProgress);

      // Assert: the rows the ranking reads (ARQ-04-API §2)
      await api.thenTheBestAttemptsOf(
        ANA,
        { gameId: 'hexa-sort', topology: 'square', levelId: 'sort-any-001', moves: 9, score: 400 },
        { gameId: 'hexa-sort', topology: 'hex', levelId: 'sort-hex-007', moves: 14, score: 900 },
      );
    });

    it('should_store_every_level_and_keep_the_better_attempt_of_each_when_a_sync_sends_several_levels', async () => {
      // Arrange
      await api.givenTheUserSynced(
        ANA,
        ProgressMother.fit({ 'fit-hex-001': { stars: 3 }, 'fit-hex-002': { stars: 1 } }),
      );

      // Act: fit-hex-001 is worse than the stored one, fit-hex-002 is better and fit-hex-003 is new
      await api.whenTheUserSyncs(
        ANA,
        ProgressMother.fit({
          'fit-hex-001': { stars: 1 },
          'fit-hex-002': { stars: 3 },
          'fit-hex-003': { stars: 2 },
        }),
      );

      // Assert
      await api.thenTheBestAttemptsOf(
        ANA,
        { levelId: 'fit-hex-001', stars: 3 },
        { levelId: 'fit-hex-002', stars: 3 },
        { levelId: 'fit-hex-003', stars: 2 },
      );
    });

    it('should_store_one_best_attempt_per_topology_when_the_variant_has_a_record', async () => {
      // Act
      await api.whenTheUserSyncs(ANA, PROGRESS_BY_GAME['hexa-lines'] as GameProgress);

      // Assert
      await api.thenTheBestAttemptsOf(ANA, {
        gameId: 'hexa-lines',
        topology: 'hex',
        levelId: '',
        score: 1240,
      });
    });
  });

  describe('RN-COM-108 · results that are not possible', () => {
    const cases: readonly [string, GameProgress][] = [
      [
        'a date more than 5 minutes in the future',
        ProgressMother.fit({ 'fit-hex-001': { achievedAt: '2999-01-01T00:00:00Z' } }),
      ],
      ['a level that is not published', ProgressMother.fit({ 'fit-hex-999': {} })],
      ['a level of another topology', ProgressMother.fit({ 'fit-square-001': {} })],
      ['a score over the cap of the variant', ProgressMother.record({ score: 999_999_999 })],
    ];

    it.each(cases)(
      'should_answer_400_implausible_result_and_store_nothing_when_the_body_has_%s',
      async (_name, progress) => {
        // Act
        await api.whenTheUserSyncs(ANA, progress);

        // Assert
        api.thenTheAnswerIs(400);
        api.thenTheProblemCodeIs('implausible-result');
        await api.thenNoProgressIsStored();
        await api.thenNoBestAttemptIsStored();
      },
    );

    it('should_keep_the_previous_progress_when_one_result_of_the_body_is_not_possible', async () => {
      // Arrange
      await api.givenTheUserSynced(ANA, ProgressMother.fit({ 'fit-hex-001': {} }));

      // Act: one level that is not published rejects the whole update, also the good one
      await api.whenTheUserSyncs(ANA, ProgressMother.fit({ 'fit-hex-002': {}, 'fit-hex-999': {} }));

      // Assert
      api.thenTheAnswerIs(400);
      api.thenTheProblemCodeIs('implausible-result');
      await api.thenTheStoredProgressOf(ANA, ProgressMother.fit({ 'fit-hex-001': {} }));
    });
  });

  describe('SEC-API-06 · the path and the body are validated (also SEC-API-03 and 08)', () => {
    const cases: readonly [string, string, object][] = [
      [
        'an unknown variant in the path',
        'hexa-tetris',
        bodyOf(PROGRESS_BY_GAME['hexa-lines'] as GameProgress),
      ],
      ['a body without sections', 'hexa-fit', {}],
      // The schema of the contract already bounds the stars and names the levels of each variant
      ['four stars', 'hexa-fit', bodyOf(ProgressMother.fit({ 'fit-hex-001': { stars: 4 } }))],
      ['zero stars', 'hexa-fit', bodyOf(ProgressMother.fit({ 'fit-hex-001': { stars: 0 } }))],
      ['a negative score', 'hexa-lines', bodyOf(ProgressMother.record({ score: -1 }))],
      [
        'a level id of another variant',
        'hexa-sort',
        bodyOf(ProgressMother.sort({ 'fit-hex-001': { moves: 3, score: 10 } })),
      ],
      ['a body with no section', 'hexa-fit', bodyOf(ProgressMother.empty())],
      [
        'an unknown topology',
        'hexa-fit',
        bodyOf(ProgressMother.fit({ 'fit-hex-001': {} }, 'octo')),
      ],
      [
        'a record for a variant with levels',
        'hexa-fit',
        bodyOf(PROGRESS_BY_GAME['hexa-lines'] as GameProgress),
      ],
      [
        'levels for a variant with a record',
        'hexa-lines',
        bodyOf(PROGRESS_BY_GAME['hexa-fit'] as GameProgress),
      ],
      [
        'a Hexa Sort attempt in Hexa Fit',
        'hexa-fit',
        bodyOf(PROGRESS_BY_GAME['hexa-sort'] as GameProgress),
      ],
      [
        'a field that is not in the contract',
        'hexa-fit',
        { ...bodyOf(ProgressMother.fit({ 'fit-hex-001': {} })), extra: 1 },
      ],
    ];

    it.each(cases)(
      'should_answer_400_validation_failed_when_the_request_has_%s',
      async (_name, gameId, body) => {
        // Act
        await api.whenTheUserSends(ANA, gameId, body);

        // Assert
        api.thenTheAnswerIs(400);
        api.thenTheProblemCodeIs('validation-failed');
        await api.thenNoProgressIsStored();
      },
    );

    it('should_answer_400_without_repeating_the_values_that_were_sent_when_the_body_is_invalid', async () => {
      // Arrange
      const progress = ProgressMother.fit({
        'fit-hex-001': { timeMs: 'secret-value-123' as unknown as number },
      });

      // Act
      await api.whenTheUserSyncs(ANA, progress);

      // Assert (D-51, SEC-API-08)
      api.thenTheAnswerIs(400);
      api.thenTheAnswerDoesNotShow('secret-value-123');
    });
  });

  describe('RN-COM-116 · the results without powers are synced apart', () => {
    it('should_answer_and_store_the_records_without_powers_when_the_app_sends_them_apart', async () => {
      // Act: 9 000 with a power and 7 500 without on `hex`; 860 only with powers on `square`
      await api.whenTheUserSyncs(ANA, ProgressMother.linesWithPowers());

      // Assert: the answer and what is read back meet the contract
      api.thenTheAnswerIs(200);
      api.thenTheAnswerIsTheProgress(ProgressMother.linesWithPowers());
      await api.thenTheStoredProgressOf(ANA, ProgressMother.linesWithPowers());
      await api.thenTheBestAttemptsOf(
        ANA,
        { topology: 'hex', score: 9000, rankedScore: 7500 },
        { topology: 'square', score: 860, rankedScore: null },
      );
    });

    it('should_keep_answering_without_ranked_and_count_the_results_without_powers_when_an_app_without_powers_syncs', async () => {
      // Act: the body of an app that does not know powers
      await api.whenTheUserSyncs(ANA, ProgressMother.linesExample());

      // Assert: the same answer as before powers, and the records count for the ranking
      api.thenTheAnswerIs(200);
      api.thenTheAnswerIsTheProgress(ProgressMother.linesExample());
      await api.thenTheBestAttemptsOf(
        ANA,
        { topology: 'hex', score: 1240, rankedScore: 1240 },
        { topology: 'square', score: 860, rankedScore: 860 },
      );
    });

    it('should_store_a_level_completed_only_with_powers_as_completed_without_a_result_without_powers', async () => {
      // Act: fit-hex-003 was completed only with powers
      await api.whenTheUserSyncs(ANA, ProgressMother.withPowers());

      // Assert
      api.thenTheAnswerIs(200);
      await api.thenTheStoredLevelsOf(ANA, 'hex', ['fit-hex-002', 'fit-hex-003']);
      await api.thenTheBestAttemptsOf(
        ANA,
        { levelId: 'fit-hex-002', timeMs: 25000, rankedTimeMs: 28000 },
        { levelId: 'fit-hex-003', timeMs: 55000, rankedTimeMs: null },
      );
    });

    it('should_answer_400_validation_failed_and_store_nothing_when_a_level_without_powers_is_not_completed', async () => {
      // Act
      await api.whenTheUserSyncs(
        ANA,
        ProgressMother.fitWithPowers({ 'fit-hex-001': {} }, { 'fit-hex-002': {} }),
      );

      // Assert
      api.thenTheAnswerIs(400);
      api.thenTheProblemCodeIs('validation-failed');
      await api.thenNoProgressIsStored();
    });

    it('should_answer_400_when_ranked_has_a_field_that_the_contract_does_not_have', async () => {
      // Act
      await api.whenTheUserSends(ANA, 'hexa-lines', {
        sections: {
          hex: {
            kind: 'highScore',
            best: { score: 10, achievedAt: '2026-11-12T18:30:00Z' },
            ranked: { best: { score: 10, achievedAt: '2026-11-12T18:30:00Z' }, powers: 0 },
          },
        },
      });

      // Assert
      api.thenTheAnswerIs(400);
      api.thenTheProblemCodeIs('validation-failed');
    });

    it('should_answer_400_and_store_nothing_when_ranked_score_is_better_than_general_score (RN-COM-83, 100, 108, 116)', async () => {
      // Arrange
      const incoherent = ProgressMother.recordWithPowers({
        gameId: 'hexa-lines',
        score: 100,
        achievedAt: '2026-11-12T18:30:00Z',
        ranked: { score: 5000, achievedAt: '2026-11-12T18:30:00Z' },
      });

      // Act
      await api.whenTheUserSyncs(ANA, incoherent);

      // Assert
      api.thenTheAnswerIs(400);
      api.thenTheProblemCodeIs('validation-failed');
      api.thenAnErrorPointsTo('/sections/hex/ranked/best');
      await api.thenNoProgressIsStored();
      await api.thenNoBestAttemptIsStored();
    });
  });

  describe('int32 bounds on progress attempts (2147483647 vs 2147483648)', () => {
    it('should_answer_400_and_store_nothing_when_fit_timeMs_is_2147483648', async () => {
      // Arrange: fit-hex-001 is valid, fit-hex-002 overflows int32 -> no partial writes
      const overflow = ProgressMother.fit({
        'fit-hex-001': { stars: 3, timeMs: 1000, moves: 2 },
        'fit-hex-002': { stars: 3, timeMs: 2_147_483_648, moves: 2 },
      });

      // Act
      await api.whenTheUserSyncs(ANA, overflow);

      // Assert
      api.thenTheAnswerIs(400);
      api.thenTheProblemCodeIs('validation-failed');
      await api.thenNoProgressIsStored();
      await api.thenNoBestAttemptIsStored();
    });

    it('should_answer_400_and_store_nothing_when_fit_ranked_timeMs_is_2147483648', async () => {
      // Arrange
      const overflowRanked = ProgressMother.fitWithPowers(
        { 'fit-hex-001': { stars: 3, timeMs: 1000, moves: 2 } },
        { 'fit-hex-001': { stars: 2, timeMs: 2_147_483_648, moves: 2 } },
      );

      // Act
      await api.whenTheUserSyncs(ANA, overflowRanked);

      // Assert
      api.thenTheAnswerIs(400);
      api.thenTheProblemCodeIs('validation-failed');
      await api.thenNoProgressIsStored();
      await api.thenNoBestAttemptIsStored();
    });

    it('should_answer_200_and_store_the_attempt_when_fit_timeMs_is_2147483647', async () => {
      // Arrange
      const maxInt32 = ProgressMother.fit({
        'fit-hex-001': { stars: 3, timeMs: 2_147_483_647, moves: 2_147_483_647 },
      });

      // Act
      await api.whenTheUserSyncs(ANA, maxInt32);

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheAnswerIsTheProgress(maxInt32);
      await api.thenTheStoredProgressOf(ANA, maxInt32);
      await api.thenTheBestAttemptsOf(ANA, {
        levelId: 'fit-hex-001',
        stars: 3,
        timeMs: 2_147_483_647,
        moves: 2_147_483_647,
      });
    });
  });

  describe('SEC-API-01 · the progress is always the one of the user of the token', () => {
    it('should_answer_400_when_the_body_names_a_user', async () => {
      // Act: the body cannot choose whose progress it changes
      await api.whenTheUserSyncsNamingInTheBody(
        LUIS,
        ANA,
        ProgressMother.fit({ 'fit-hex-001': {} }),
      );

      // Assert
      api.thenTheAnswerIs(400);
      api.thenTheProblemCodeIs('validation-failed');
      await api.thenTheStoredProgressOf(ANA);
    });

    it('should_store_the_progress_for_the_user_of_the_token_when_the_query_names_another_user', async () => {
      // Act: Luis puts the id of Ana in the query
      await api.whenTheUserSyncsNamingInTheQuery(
        LUIS,
        ANA,
        ProgressMother.fit({ 'fit-hex-001': {} }),
      );

      // Assert: the query is not read; the progress is of Luis, and Ana has none
      api.thenTheAnswerIs(200);
      await api.thenTheStoredProgressOf(ANA);
      await api.thenTheStoredProgressOf(LUIS, ProgressMother.fit({ 'fit-hex-001': {} }));
    });

    it('should_answer_401_and_store_nothing_when_there_is_no_token', async () => {
      // Act
      await api.whenTheProgressIsSyncedWithoutAToken(ProgressMother.fit({ 'fit-hex-001': {} }));

      // Assert
      api.thenTheAnswerIs(401);
      api.thenItAsksForABearerToken();
      await api.thenNoProgressIsStored();
    });
  });

  describe('API-03 · the user of a valid token no longer exists', () => {
    it('should_answer_401_with_invalid_token_and_store_nothing_when_the_user_was_deleted_after_the_token_was_issued', async () => {
      // Arrange: the token of Ana is still valid, but her account is gone
      await api.givenTheUserWasDeleted(ANA);

      // Act
      await api.whenTheUserSyncs(ANA, ProgressMother.fit({ 'fit-hex-001': {} }));

      // Assert
      api.thenTheAnswerIs(401);
      api.thenTheProblemCodeIs('unauthorized');
      api.thenItSaysTheTokenIsInvalid();
      await api.thenNoProgressIsStored();
    });
  });

  describe('ARQ-04-API §3 · syncs of the same user at the same time', () => {
    it('should_keep_every_level_when_8_syncs_of_the_same_variant_arrive_at_once', async () => {
      // Arrange: 8 devices, each with a different level, and no stored progress yet
      const devices = FIT_HEX_LEVELS.map((id) => ProgressMother.fit({ [id]: {} }));

      // Act
      await api.whenTheUserSyncsAtOnce(ANA, ...devices);

      // Assert: no sync lost the levels of another (FOR UPDATE)
      api.thenEveryAnswerIs(200);
      await api.thenTheStoredLevelsOf(ANA, 'hex', FIT_HEX_LEVELS);
      await api.thenTheNumberOfBestAttemptsOf(ANA, 8);
    });
  });
});

describe('RN-COM-108 · PUT /v1/me/progress/{gameId} with the score caps of the configuration', () => {
  let capped: ProgressHttpTestApi;

  beforeAll(async () => {
    capped = await ProgressHttpTestApi.start({ SCORE_CAP_HEXA_LINES: '1000' });
  });

  afterAll(async () => {
    await capped.close();
  });

  beforeEach(async () => {
    await capped.reset();
    await capped.givenTheUsers(ANA);
  });

  it('should_answer_400_implausible_result_when_a_record_is_over_the_cap_set_in_the_environment', async () => {
    // Arrange: 1240 is far below the default cap of Hexa Lines, but over the one of this environment
    const record = ProgressMother.record({ score: 1240, achievedAt: '2026-11-12T18:30:00Z' });

    // Act
    await capped.whenTheUserSyncs(ANA, record);

    // Assert
    capped.thenTheAnswerIs(400);
    capped.thenTheProblemCodeIs('implausible-result');
    await capped.thenNoProgressIsStored();
  });
});
