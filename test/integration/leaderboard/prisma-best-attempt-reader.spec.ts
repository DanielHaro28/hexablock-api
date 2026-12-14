import { afterAll, describe, it } from '@jest/globals';
import type { RankingScope } from '../../../src/modules/leaderboard/application/best-attempt-reader.js';
import {
  EndlessRanking,
  FitLevelRanking,
  type IRankingPolicy,
  LevelsGlobalRanking,
  SortLevelRanking,
} from '../../../src/modules/leaderboard/domain/ranking-policies.js';
import { RankingStoreTestApi } from '../../support/api/ranking-store.test-api.js';
import type { StoredResult } from '../../support/in-memory-best-attempt-reader.js';
import { BestAttemptMother } from '../../support/mothers/best-attempt.mother.js';

const FIT_HEX_003 = BestAttemptMother.fitHex003;
const FIT_HEX_004: RankingScope = { ...FIT_HEX_003, levelId: 'fit-hex-004' };
const SORT_HEX_002: RankingScope = {
  gameId: 'hexa-sort',
  topology: 'hex',
  levelId: 'sort-any-002',
};
const LINES_HEX = BestAttemptMother.linesHex;
const FIT_GLOBAL_HEX: RankingScope = { gameId: 'hexa-fit', topology: 'hex', levelId: null };

const TIME = '2026-11-20T10:00:00.000Z';

describe('API-04 · PrismaBestAttemptReader (PostgreSQL)', () => {
  afterAll(() => RankingStoreTestApi.close());

  describe('E-COM-3 · the order of a ranking by level', () => {
    it('should_order_the_hexa_fit_level_like_the_example_when_the_three_players_have_a_best_attempt', async () => {
      // Arrange
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(
        BestAttemptMother.fitLevel({ name: 'Ana', stars: 3, timeMs: 50000, moves: 4 }),
        BestAttemptMother.fitLevel({ name: 'Beto', stars: 3, timeMs: 50000, moves: 3 }),
        BestAttemptMother.fitLevel({ name: 'Caro', stars: 2, timeMs: 30000, moves: 6 }),
      );

      // Act
      await ranking.whenAPageIsRead(FIT_HEX_003, new FitLevelRanking(), 20, 0);

      // Assert
      ranking.thenTheTotalIs(3);
      ranking.thenTheFitRowsAre(
        [1, 'Beto', 3, 50000, 3],
        [2, 'Ana', 3, 50000, 4],
        [3, 'Caro', 2, 30000, 6],
      );
    });

    it('should_order_the_hexa_sort_level_like_the_example_when_the_three_players_have_a_best_attempt', async () => {
      // Arrange
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(
        BestAttemptMother.sortLevel({ name: 'Ana', scope: SORT_HEX_002, moves: 12, score: 240 }),
        BestAttemptMother.sortLevel({ name: 'Beto', scope: SORT_HEX_002, moves: 12, score: 265 }),
        BestAttemptMother.sortLevel({ name: 'Caro', scope: SORT_HEX_002, moves: 10, score: 224 }),
      );

      // Act
      await ranking.whenAPageIsRead(SORT_HEX_002, new SortLevelRanking());

      // Assert
      ranking.thenTheNamesAre('Caro', 'Beto', 'Ana');
    });
  });

  describe('ARQ-04-API §4 · the database orders like the domain', () => {
    it.each<[string, RankingScope, IRankingPolicy]>([
      ['highScore', LINES_HEX, new EndlessRanking()],
      ['fitLevel', FIT_HEX_003, new FitLevelRanking()],
      ['sortLevel', SORT_HEX_002, new SortLevelRanking()],
    ])(
      'should_give_the_order_of_compare_when_the_%s_results_tie_in_several_ways',
      async (_kind, scope, policy) => {
        // Arrange: few distinct values and two dates that repeat every 12 players, so each combination appears twice
        // and the user id breaks ties on every criterion and on the date
        const results = Array.from({ length: 24 }, (_, index) =>
          BestAttemptMother.withEveryValue({
            scope,
            name: `Player${String(index).padStart(2, '0')}`,
            stars: 1 + (index % 3),
            timeMs: 1000 * (index % 2),
            moves: index % 4,
            score: 100 * (index % 3),
            achievedAt: new Date(Date.parse(TIME) + 60_000 * (index % 2)).toISOString(),
          }),
        );
        const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(...results);

        // Act
        await ranking.whenAPageIsRead(scope, policy);

        // Assert
        ranking.thenTheNamesFollowTheOrderOf(policy);
      },
    );

    it('should_match_page_and_position_order_when_score_and_achieved_at_are_tied', async () => {
      // Arrange: two players with the exact same score and achievedAt timestamp
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(
        BestAttemptMother.record({ name: 'Ana', scope: LINES_HEX, score: 500, achievedAt: TIME }),
        BestAttemptMother.record({ name: 'Beto', scope: LINES_HEX, score: 500, achievedAt: TIME }),
      );
      const policy = new EndlessRanking();

      // Act
      await ranking.whenAPageIsRead(LINES_HEX, policy, 20, 0);

      // Assert: page order matches domain compare, and positionOf matches page ranks
      ranking.thenTheNamesFollowTheOrderOf(policy);
      await ranking.whenThePositionIsAskedOf('Ana', LINES_HEX, policy);
      ranking.thenTheOwnPositionMatchesThePageRank('Ana');
      await ranking.whenThePositionIsAskedOf('Beto', LINES_HEX, policy);
      ranking.thenTheOwnPositionMatchesThePageRank('Beto');
    });
  });

  describe('RN-COM-104 · the global ranking of a variant with levels', () => {
    it('should_count_the_completed_levels_and_add_the_stars_when_the_variant_is_hexa_fit', async () => {
      // Arrange: Ana has two levels; Beto has one level with more stars; a record row never counts
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(
        BestAttemptMother.fitLevel({ name: 'Ana', stars: 1, timeMs: 1, moves: 1 }),
        BestAttemptMother.fitLevel({
          name: 'Ana',
          scope: FIT_HEX_004,
          stars: 2,
          timeMs: 1,
          moves: 1,
        }),
        BestAttemptMother.fitLevel({ name: 'Beto', stars: 3, timeMs: 1, moves: 1 }),
      );

      // Act
      await ranking.whenAPageIsRead(FIT_GLOBAL_HEX, new LevelsGlobalRanking(true), 20, 0);

      // Assert
      ranking.thenTheTotalIs(2);
      ranking.thenTheGlobalRowsAre([1, 'Ana', 2, 3], [2, 'Beto', 1, 3]);
    });

    it('should_put_first_who_completed_the_levels_earlier_when_two_players_have_the_same_totals', async () => {
      // Arrange: the date of the totals is the last level that counts
      const level = { stars: 3, timeMs: 1, moves: 1 };
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(
        BestAttemptMother.fitLevel({ name: 'Ana', ...level, achievedAt: '2026-11-20T09:00:00Z' }),
        BestAttemptMother.fitLevel({
          name: 'Ana',
          scope: FIT_HEX_004,
          ...level,
          achievedAt: '2026-11-21T09:00:00Z',
        }),
        BestAttemptMother.fitLevel({ name: 'Beto', ...level, achievedAt: '2026-11-20T12:00:00Z' }),
        BestAttemptMother.fitLevel({
          name: 'Beto',
          scope: FIT_HEX_004,
          ...level,
          achievedAt: '2026-11-20T13:00:00Z',
        }),
      );

      // Act
      await ranking.whenAPageIsRead(FIT_GLOBAL_HEX, new LevelsGlobalRanking(true));

      // Assert: Beto finished both on the 20th, Ana on the 21st
      ranking.thenTheNamesAre('Beto', 'Ana');
    });
  });

  describe('RN-COM-100 · only the results of the variant, the topology and the level', () => {
    it('should_leave_out_the_results_of_another_level_topology_or_variant_when_a_level_is_asked', async () => {
      // Arrange
      const level = { stars: 3, timeMs: 1, moves: 1 };
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(
        BestAttemptMother.fitLevel({ name: 'Ana', ...level }),
        BestAttemptMother.fitLevel({ name: 'Beto', scope: FIT_HEX_004, ...level }),
        BestAttemptMother.fitLevel({
          name: 'Caro',
          scope: { ...FIT_HEX_003, topology: 'square' },
          ...level,
        }),
        BestAttemptMother.sortLevel({
          name: 'Dani',
          scope: { ...SORT_HEX_002, levelId: 'fit-hex-003' },
          moves: 1,
          score: 1,
        }),
      );

      // Act
      await ranking.whenAPageIsRead(FIT_HEX_003, new FitLevelRanking());

      // Assert
      ranking.thenTheNamesAre('Ana');
    });
  });

  describe('RN-COM-100 · only the results without powers (RN-COM-116)', () => {
    it('should_leave_out_a_level_completed_only_with_powers_when_its_ranking_is_read', async () => {
      // Arrange: Beto completed fit-hex-003 better than Ana, but only with powers
      const ranking = (await RankingStoreTestApi.start())
        .givenTheBestAttempts(BestAttemptMother.fitLevel({ name: 'Ana', stars: 2 }))
        .givenTheBestAttemptsOnlyWithPowers(BestAttemptMother.fitLevel({ name: 'Beto', stars: 3 }));

      // Act
      await ranking.whenAPageIsRead(FIT_HEX_003, new FitLevelRanking());

      // Assert
      ranking.thenTheTotalIs(1);
      ranking.thenTheNamesAre('Ana');
    });

    it('should_show_the_record_without_powers_and_not_the_one_with_powers_when_the_record_used_powers', async () => {
      // Arrange: Ana reached 9 000 with a power; without powers her record is 7 500 (E-POD-4); Beto has 8 000
      const ranking = (await RankingStoreTestApi.start())
        .givenTheBestAttemptWithPowers(BestAttemptMother.record({ name: 'Ana', score: 7500 }), {
          score: 9000,
        })
        .givenTheBestAttempts(BestAttemptMother.record({ name: 'Beto', score: 8000 }));

      // Act
      await ranking.whenAPageIsRead(LINES_HEX, new EndlessRanking());

      // Assert
      ranking.thenTheRanksAndNamesAre([1, 'Beto'], [2, 'Ana']);
      ranking.thenTheScoresAre(8000, 7500);
    });

    it('should_not_count_a_level_completed_only_with_powers_when_the_global_ranking_is_read', async () => {
      // Arrange: Ana completed fit-hex-004 only with powers; Beto completed both without them
      const level = { stars: 3, timeMs: 1, moves: 1 };
      const ranking = (await RankingStoreTestApi.start())
        .givenTheBestAttempts(
          BestAttemptMother.fitLevel({ name: 'Ana', ...level }),
          BestAttemptMother.fitLevel({ name: 'Beto', ...level }),
          BestAttemptMother.fitLevel({
            name: 'Beto',
            scope: FIT_HEX_004,
            stars: 1,
            timeMs: 1,
            moves: 1,
          }),
        )
        .givenTheBestAttemptsOnlyWithPowers(
          BestAttemptMother.fitLevel({ name: 'Ana', scope: FIT_HEX_004, ...level }),
        );

      // Act
      await ranking.whenAPageIsRead(FIT_GLOBAL_HEX, new LevelsGlobalRanking(true));

      // Assert: Ana counts one level and three stars
      ranking.thenTheGlobalRowsAre([1, 'Beto', 2, 4], [2, 'Ana', 1, 3]);
    });

    it('should_not_give_a_position_to_a_player_whose_only_result_used_powers', async () => {
      // Arrange
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttemptsOnlyWithPowers(
        BestAttemptMother.fitLevel({ name: 'Ana' }),
      );

      // Act
      await ranking.whenThePositionIsAskedOf('Ana', FIT_HEX_003, new FitLevelRanking());

      // Assert
      ranking.thenThereIsNoOwnPosition();
    });
  });

  describe('D-46 · pages and the own position', () => {
    function fiveRecords(): StoredResult[] {
      return (
        [
          ['Ana', 10],
          ['Beto', 50],
          ['Caro', 40],
          ['Dani', 30],
          ['Eli', 20],
        ] as const
      ).map(([name, score]) => BestAttemptMother.record({ name, score, scope: LINES_HEX }));
    }

    it('should_answer_the_rows_after_the_offset_with_their_rank_in_the_whole_ranking_when_a_page_is_asked', async () => {
      // Arrange
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(...fiveRecords());

      // Act
      await ranking.whenAPageIsRead(LINES_HEX, new EndlessRanking(), 2, 2);

      // Assert
      ranking.thenTheTotalIs(5);
      ranking.thenTheRanksAndNamesAre([3, 'Dani'], [4, 'Eli']);
    });

    it('should_answer_the_total_and_no_rows_when_the_offset_is_past_the_end', async () => {
      // Arrange
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(...fiveRecords());

      // Act
      await ranking.whenAPageIsRead(LINES_HEX, new EndlessRanking(), 20, 50);

      // Assert
      ranking.thenThePageIs({ total: 5, rows: [] });
    });

    it('should_answer_the_total_and_no_rows_when_the_offset_is_exactly_the_number_of_results', async () => {
      // Arrange
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(...fiveRecords());

      // Act
      await ranking.whenAPageIsRead(LINES_HEX, new EndlessRanking(), 20, 5);

      // Assert
      ranking.thenThePageIs({ total: 5, rows: [] });
    });

    it('should_answer_a_total_of_zero_and_no_rows_when_nobody_has_a_result_in_that_ranking', async () => {
      // Arrange
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(
        BestAttemptMother.record({ name: 'Ana', score: 10, scope: BestAttemptMother.mergeHex }),
      );

      // Act
      await ranking.whenAPageIsRead(LINES_HEX, new EndlessRanking(), 20, 0);

      // Assert
      ranking.thenThePageIs({ total: 0, rows: [] });
    });

    it('should_answer_the_total_of_the_whole_ranking_when_the_page_is_the_last_and_shorter', async () => {
      // Arrange
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(...fiveRecords());

      // Act
      await ranking.whenAPageIsRead(LINES_HEX, new EndlessRanking(), 3, 3);

      // Assert
      ranking.thenTheTotalIs(5);
      ranking.thenTheRanksAndNamesAre([4, 'Eli'], [5, 'Ana']);
    });

    it('should_count_players_and_not_levels_when_a_global_page_is_past_the_end', async () => {
      // Arrange: Ana has two levels and Beto one, so the global ranking has two players
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(
        BestAttemptMother.fitLevel({ name: 'Ana' }),
        BestAttemptMother.fitLevel({ name: 'Ana', scope: FIT_HEX_004 }),
        BestAttemptMother.fitLevel({ name: 'Beto' }),
      );

      // Act
      await ranking.whenAPageIsRead(FIT_GLOBAL_HEX, new LevelsGlobalRanking(true), 20, 10);

      // Assert
      ranking.thenThePageIs({ total: 2, rows: [] });
    });

    it('should_answer_the_position_of_a_user_in_the_whole_ranking_when_they_have_a_result', async () => {
      // Arrange: Ana is last
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(...fiveRecords());

      // Act
      await ranking.whenThePositionIsAskedOf('Ana', LINES_HEX, new EndlessRanking());

      // Assert
      ranking.thenTheOwnPositionIs(5, 'Ana', { score: 10, achievedAt: TIME });
    });

    it('should_answer_null_when_the_user_has_no_result_in_that_ranking', async () => {
      // Arrange
      const ranking = (await RankingStoreTestApi.start())
        .givenTheBestAttempts(...fiveRecords())
        .givenThePlayer('Fede');

      // Act
      await ranking.whenThePositionIsAskedOf('Fede', LINES_HEX, new EndlessRanking());

      // Assert
      ranking.thenThereIsNoOwnPosition();
    });
  });

  describe('RN-COM-106 · never the email', () => {
    it('should_not_carry_the_email_in_any_row_when_a_page_is_read', async () => {
      // Arrange
      const ranking = (await RankingStoreTestApi.start()).givenTheBestAttempts(
        BestAttemptMother.record({ name: 'Ana', score: 10, scope: LINES_HEX }),
      );

      // Act
      await ranking.whenAPageIsRead(LINES_HEX, new EndlessRanking(), 20, 0);

      // Assert
      ranking.thenNoRowCarriesTheEmail();
    });
  });
});
