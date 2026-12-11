import { afterEach, beforeEach, describe, it } from '@jest/globals';
import { LeaderboardHttpTestApi } from '../support/api/leaderboard-http.test-api.js';
import { BestAttemptMother } from '../support/mothers/best-attempt.mother.js';

describe('API-04 · GET /v1/leaderboard/{gameId} (PostgreSQL)', () => {
  let ranking: LeaderboardHttpTestApi;

  beforeEach(async () => {
    // A new app per test: the page cache lives in the app and must not carry answers between tests
    ranking = await LeaderboardHttpTestApi.start();
  });

  afterEach(async () => {
    await ranking.close();
  });

  describe('E-COM-3 · the ranking of a level through the API', () => {
    it('should_answer_the_example_with_the_own_position_when_ana_asks_for_the_hexa_fit_level', async () => {
      // Arrange
      ranking.givenTheSyncedResults(
        BestAttemptMother.fitLevel({ name: 'Ana', stars: 3, timeMs: 50000, moves: 4 }),
        BestAttemptMother.fitLevel({ name: 'Beto', stars: 3, timeMs: 50000, moves: 3 }),
        BestAttemptMother.fitLevel({ name: 'Caro', stars: 2, timeMs: 30000, moves: 6 }),
      );

      // Act
      await ranking.whenThePlayerReadsTheRanking(
        'Ana',
        'hexa-fit',
        'topology=hex&levelId=fit-hex-003&limit=20',
      );

      // Assert
      ranking.thenTheAnswerIs(200);
      ranking.thenTheRankingIsTheOneOfTheExample('E-COM-3.fit-level.leaderboard.json');
    });

    it('should_answer_the_example_without_own_position_when_the_hexa_sort_level_is_asked_without_a_token', async () => {
      // Arrange: a Hexa Sort level of topology `any`, played with hexagons
      const scope = BestAttemptMother.sortAny002OnHex;
      ranking.givenTheSyncedResults(
        BestAttemptMother.sortLevel({ name: 'Ana', moves: 12, score: 240, scope }),
        BestAttemptMother.sortLevel({ name: 'Beto', moves: 12, score: 265, scope }),
        BestAttemptMother.sortLevel({ name: 'Caro', moves: 10, score: 224, scope }),
      );

      // Act
      await ranking.whenSomeoneReadsTheRanking(
        'hexa-sort',
        'topology=hex&levelId=sort-any-002&limit=20',
      );

      // Assert
      ranking.thenTheAnswerIs(200);
      ranking.thenTheRankingIsTheOneOfTheExample('E-COM-3.sort-level.leaderboard.json');
    });
  });

  describe('API-04 · the flow of every variant', () => {
    it.each([
      ['hexa-lines', BestAttemptMother.record({ score: 1240 }), 'topology=hex', { score: 1240 }],
      [
        'hexa-merge',
        BestAttemptMother.record({ score: 5120, scope: BestAttemptMother.mergeHex }),
        'topology=hex',
        { score: 5120 },
      ],
      [
        'hexa-fit',
        BestAttemptMother.fitLevel({ stars: 2, timeMs: 41000, moves: 6 }),
        'topology=hex&levelId=fit-hex-003',
        { stars: 2, timeMs: 41000, moves: 6 },
      ],
      [
        'hexa-sort',
        BestAttemptMother.sortLevel({
          moves: 9,
          score: 400,
          scope: BestAttemptMother.sortAny002OnHex,
        }),
        'topology=hex&levelId=sort-any-002',
        { moves: 9, score: 400 },
      ],
    ])(
      'should_show_the_synced_result_in_the_ranking_when_the_variant_is_%s',
      async (gameId, result, query, shown) => {
        // Arrange: register, sync and read back, like the app
        ranking.givenTheSyncedResults(result);

        // Act
        await ranking.whenThePlayerReadsTheRanking('Ana', gameId, query);

        // Assert: the position of the page and the own position are the same
        const entry = { rank: 1, displayName: 'Ana', ...shown };
        ranking.thenTheRankingShows({ gameId, total: 1, entries: [entry], me: entry });
      },
    );

    it('should_rank_by_completed_levels_and_stars_when_hexa_fit_is_asked_without_a_level', async () => {
      // Arrange: Ana completed two levels, Beto one with three stars
      ranking.givenTheSyncedResults(
        BestAttemptMother.fitLevel({ name: 'Ana', stars: 1, timeMs: 9000, moves: 9 }),
        BestAttemptMother.fitLevel({
          name: 'Ana',
          stars: 1,
          timeMs: 9000,
          moves: 9,
          scope: BestAttemptMother.fitHex004,
        }),
        BestAttemptMother.fitLevel({ name: 'Beto', stars: 3, timeMs: 1000, moves: 3 }),
      );

      // Act
      await ranking.whenSomeoneReadsTheRanking('hexa-fit', 'topology=hex');

      // Assert
      ranking.thenTheRankingShows({
        kind: 'levelsGlobal',
        levelId: null,
        entries: [
          { rank: 1, displayName: 'Ana', completedLevels: 2, totalStars: 2 },
          { rank: 2, displayName: 'Beto', completedLevels: 1, totalStars: 3 },
        ],
      });
    });

    it('should_answer_only_the_topology_that_was_asked_when_a_player_has_records_in_two', async () => {
      // Arrange
      ranking.givenTheSyncedResults(
        BestAttemptMother.record({ name: 'Ana', score: 900 }),
        BestAttemptMother.record({
          name: 'Beto',
          score: 1500,
          scope: BestAttemptMother.linesSquare,
        }),
      );

      // Act
      await ranking.whenSomeoneReadsTheRanking('hexa-lines', 'topology=hex');

      // Assert
      ranking.thenTheRankingShows({
        total: 1,
        entries: [{ displayName: 'Ana', score: 900 }],
      });
    });
  });

  describe('RN-COM-100 · the rankings use only the results without powers (RN-COM-116)', () => {
    it('should_leave_out_a_level_completed_only_with_powers_when_its_ranking_is_read', async () => {
      // Arrange: Beto was faster than Ana, but only with powers
      ranking
        .givenTheSyncedResults(BestAttemptMother.fitLevel({ name: 'Ana', stars: 2, timeMs: 41000 }))
        .givenTheSyncedResultWithPowers(
          BestAttemptMother.fitLevel({ name: 'Beto', stars: 3, timeMs: 20000 }),
        );

      // Act
      await ranking.whenThePlayerReadsTheRanking(
        'Beto',
        'hexa-fit',
        'topology=hex&levelId=fit-hex-003',
      );

      // Assert
      ranking.thenTheRankingShows({
        total: 1,
        entries: [{ rank: 1, displayName: 'Ana', stars: 2, timeMs: 41000 }],
        me: null,
      });
    });

    it('should_show_the_record_without_powers_when_a_better_record_used_powers', async () => {
      // Arrange: Ana reached 9 000 with a Bomba; her record without powers is 7 500 (E-POD-4)
      ranking.givenTheSyncedResultWithPowers(
        BestAttemptMother.record({ name: 'Ana', score: 9000 }),
        BestAttemptMother.record({ name: 'Ana', score: 7500 }),
      );

      // Act
      await ranking.whenThePlayerReadsTheRanking('Ana', 'hexa-lines', 'topology=hex');

      // Assert
      const entry = { rank: 1, displayName: 'Ana', score: 7500 };
      ranking.thenTheRankingShows({ total: 1, entries: [entry], me: entry });
    });

    it('should_not_count_a_level_completed_only_with_powers_when_the_global_ranking_is_read', async () => {
      // Arrange: Ana completed fit-hex-003 without powers and fit-hex-004 only with them
      ranking
        .givenTheSyncedResults(BestAttemptMother.fitLevel({ name: 'Ana', stars: 3 }))
        .givenTheSyncedResultWithPowers(
          BestAttemptMother.fitLevel({ name: 'Ana', stars: 3, scope: BestAttemptMother.fitHex004 }),
        );

      // Act
      await ranking.whenSomeoneReadsTheRanking('hexa-fit', 'topology=hex');

      // Assert
      ranking.thenTheRankingShows({
        total: 1,
        entries: [{ rank: 1, displayName: 'Ana', completedLevels: 1, totalStars: 3 }],
      });
    });
  });

  describe('RN-COM-106 · the own position and the public name', () => {
    it('should_answer_the_own_position_when_the_caller_is_outside_the_page', async () => {
      // Arrange: three records; Caro is third and the page has one entry
      ranking.givenTheSyncedResults(
        BestAttemptMother.record({ name: 'Ana', score: 300 }),
        BestAttemptMother.record({ name: 'Beto', score: 200 }),
        BestAttemptMother.record({ name: 'Caro', score: 100 }),
      );

      // Act
      await ranking.whenThePlayerReadsTheRanking('Caro', 'hexa-lines', 'topology=hex&limit=1');

      // Assert
      ranking.thenTheRankingShows({
        total: 3,
        limit: 1,
        offset: 0,
        entries: [{ rank: 1, displayName: 'Ana' }],
        me: { rank: 3, displayName: 'Caro', score: 100 },
      });
    });

    it('should_answer_without_own_position_and_not_401_when_the_token_is_not_valid', async () => {
      // Arrange: the route is public, so a bad token is only an anonymous caller
      ranking.givenTheSyncedResults(BestAttemptMother.record({ name: 'Ana', score: 300 }));

      // Act
      await ranking.whenSomeoneReadsTheRankingWithAnInvalidToken('hexa-lines', 'topology=hex');

      // Assert
      ranking.thenTheAnswerIs(200);
      ranking.thenThereIsNoOwnPosition();
    });

    it('should_never_answer_an_email_when_a_ranking_is_read', async () => {
      // Arrange
      ranking.givenTheSyncedResults(BestAttemptMother.record({ name: 'Ana', score: 300 }));

      // Act
      await ranking.whenThePlayerReadsTheRanking('Ana', 'hexa-lines', 'topology=hex');

      // Assert
      ranking.thenTheAnswerNeverShowsAnEmail();
    });
  });

  describe('D-42 · the page is cached and the own position is not', () => {
    it('should_answer_the_same_page_and_a_fresh_own_position_when_a_result_changes_within_30_seconds', async () => {
      // Arrange: Ana reads the ranking, then Beto syncs a better record
      ranking
        .givenTheSyncedResults(BestAttemptMother.record({ name: 'Ana', score: 300 }))
        .givenThePlayerReadTheRanking('Ana', 'hexa-lines', 'topology=hex')
        .givenTheSyncedResults(BestAttemptMother.record({ name: 'Beto', score: 900 }));

      // Act
      await ranking.whenThePlayerReadsTheRanking('Ana', 'hexa-lines', 'topology=hex');

      // Assert: the page is still the cached one, but Ana's own position already counts Beto
      ranking.thenTheRankingShows({
        total: 1,
        entries: [{ rank: 1, displayName: 'Ana' }],
        me: { rank: 2, displayName: 'Ana' },
      });
    });
  });

  describe('SEC-API-03 · the request is validated', () => {
    it.each([
      ['an unknown variant', 'hexa-tetris', 'topology=hex'],
      ['no topology', 'hexa-lines', ''],
      ['an unknown topology', 'hexa-lines', 'topology=octo'],
      ['a level id with another shape', 'hexa-fit', 'topology=hex&levelId=level-1'],
      ['a page of more than 100', 'hexa-lines', 'topology=hex&limit=101'],
      ['a page of 0', 'hexa-lines', 'topology=hex&limit=0'],
      ['a negative offset', 'hexa-lines', 'topology=hex&offset=-1'],
      ['a level for a variant without levels', 'hexa-lines', 'topology=hex&levelId=fit-hex-003'],
      ['a user id in the query (SEC-API-01)', 'hexa-lines', 'topology=hex&userId=someone'],
    ])(
      'should_answer_400_validation_failed_when_the_request_has_%s',
      async (_name, gameId, query) => {
        // Act
        await ranking.whenSomeoneReadsTheRanking(gameId, query);

        // Assert
        ranking.thenTheProblemIs(400, 'validation-failed');
      },
    );

    it.each([
      ['a level that is not published', 'hexa-fit', 'topology=hex&levelId=fit-hex-999'],
      ['a level of another topology', 'hexa-fit', 'topology=square&levelId=fit-hex-003'],
      ['a level of another variant', 'hexa-sort', 'topology=hex&levelId=fit-hex-003'],
    ])('should_answer_404_when_the_request_names_%s', async (_name, gameId, query) => {
      // Act
      await ranking.whenSomeoneReadsTheRanking(gameId, query);

      // Assert
      ranking.thenTheProblemIs(404, 'not-found');
    });

    it('should_use_a_page_of_20_from_the_start_when_limit_and_offset_are_not_sent', async () => {
      // Act
      await ranking.whenSomeoneReadsTheRanking('hexa-lines', 'topology=hex');

      // Assert (the defaults of the contract)
      ranking.thenTheRankingShows({
        limit: 20,
        offset: 0,
        total: 0,
        entries: [],
        me: null,
      });
    });
  });
});
