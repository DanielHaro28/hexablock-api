import { describe, it } from '@jest/globals';
import { NotFoundError, ValidationError } from '../../../../src/common/domain/domain-error.js';
import { LeaderboardTestApi } from '../../../support/api/leaderboard.test-api.js';
import { BestAttemptMother } from '../../../support/mothers/best-attempt.mother.js';

const FIT_HEX_003 = BestAttemptMother.fitHex003;
const LINES_HEX = BestAttemptMother.linesHex;
const FIFTH_ANY_001_ON_HEX = BestAttemptMother.fifthAny001OnHex;

/** The records of Hexa Lines on the hexagon board. */
const LINES_RECORDS = [
  BestAttemptMother.record({ name: 'Ana', score: 860 }),
  BestAttemptMother.record({ name: 'Beto', score: 1240 }),
];

describe('API-04 · GetLeaderboardUseCase', () => {
  describe('E-COM-3 · the page of a ranking by level', () => {
    it('should_answer_the_page_of_the_example_when_the_ranking_of_a_hexa_fit_level_is_asked', async () => {
      // Arrange
      const leaderboard = new LeaderboardTestApi().givenTheRankingOfECom3();

      // Act
      await leaderboard.whenTheRankingIsAsked({ ...FIT_HEX_003, userId: 'ana' });

      // Assert
      leaderboard.thenTheAnswerIs({
        gameId: 'hexa-fit',
        topology: 'hex',
        levelId: 'fit-hex-003',
        kind: 'fitLevel',
        total: 3,
        limit: 20,
        offset: 0,
        entries: [
          { rank: 1, displayName: 'Beto', stars: 3, timeMs: 50000, moves: 3 },
          { rank: 2, displayName: 'Ana', stars: 3, timeMs: 50000, moves: 4 },
          { rank: 3, displayName: 'Caro', stars: 2, timeMs: 30000, moves: 6 },
        ],
        me: { rank: 2, displayName: 'Ana', stars: 3, timeMs: 50000, moves: 4 },
      });
    });
  });

  describe('RN-COM-106 · the position of the caller', () => {
    it('should_answer_the_own_position_when_it_is_outside_the_page', async () => {
      // Arrange
      const leaderboard = new LeaderboardTestApi().givenTheRankingOfECom3();

      // Act: a page of one entry, and Caro is third
      await leaderboard.whenTheRankingIsAsked({ ...FIT_HEX_003, limit: 1, userId: 'caro' });

      // Assert
      leaderboard.thenThePageHasEntries(1);
      leaderboard.thenTheOwnPositionIs({
        rank: 3,
        displayName: 'Caro',
        stars: 2,
        timeMs: 30000,
        moves: 6,
      });
    });

    it('should_answer_no_own_position_when_the_request_has_no_user', async () => {
      // Arrange
      const leaderboard = new LeaderboardTestApi().givenTheRankingOfECom3();

      // Act
      await leaderboard.whenTheRankingIsAsked(FIT_HEX_003);

      // Assert
      leaderboard.thenThereIsNoOwnPosition();
    });

    it('should_answer_no_own_position_when_the_user_has_no_result_in_that_ranking', async () => {
      // Arrange
      const leaderboard = new LeaderboardTestApi().givenTheRankingOfECom3();

      // Act
      await leaderboard.whenTheRankingIsAsked({ ...FIT_HEX_003, userId: 'dani' });

      // Assert
      leaderboard.thenThereIsNoOwnPosition();
    });
  });

  describe('RN-COM-100 · the ranking of the variant and the topology', () => {
    it('should_answer_the_records_when_the_variant_has_no_levels', async () => {
      // Arrange
      const leaderboard = new LeaderboardTestApi().givenTheBestAttempts(...LINES_RECORDS);

      // Act
      await leaderboard.whenTheRankingIsAsked(LINES_HEX);

      // Assert
      leaderboard.thenTheKindIs('highScore');
      leaderboard.thenTheLevelIs(null);
      leaderboard.thenTheEntriesAre([
        { rank: 1, displayName: 'Beto', score: 1240 },
        { rank: 2, displayName: 'Ana', score: 860 },
      ]);
    });

    it('should_answer_an_empty_page_when_nobody_has_a_result_in_that_topology', async () => {
      // Arrange: the records are on the hexagon board
      const leaderboard = new LeaderboardTestApi().givenTheBestAttempts(...LINES_RECORDS);

      // Act
      await leaderboard.whenTheRankingIsAsked({ ...LINES_HEX, topology: 'tri' });

      // Assert
      leaderboard.thenTheTotalIs(0);
      leaderboard.thenTheEntriesAre([]);
    });

    it('should_skip_the_first_positions_when_an_offset_is_asked', async () => {
      // Arrange
      const leaderboard = new LeaderboardTestApi().givenTheRankingOfECom3();

      // Act
      await leaderboard.whenTheRankingIsAsked({ ...FIT_HEX_003, limit: 2, offset: 1 });

      // Assert: the ranks stay the ones of the whole ranking
      leaderboard.thenTheTotalIs(3);
      leaderboard.thenTheRanksAre(2, 3);
    });
  });

  describe('the level of the request', () => {
    it('should_reject_the_request_when_a_variant_without_levels_is_asked_for_a_level', async () => {
      // Arrange
      const leaderboard = new LeaderboardTestApi().givenAPublishedLevel(
        'fit-hex-003',
        'hexa-fit',
        'hex',
      );

      // Act
      await leaderboard.whenTheRankingIsAsked({ ...LINES_HEX, levelId: 'fit-hex-003' });

      // Assert
      leaderboard.thenItIsRejectedWith(ValidationError);
      leaderboard.thenItRejectsTheField('/levelId', 'not-allowed');
    });

    it.each([
      ['a level that is not published', 'hexa-fit', 'hex', 'fit-hex-999'],
      ['a level of another topology', 'hexa-fit', 'hex', 'fit-square-001'],
      ['a level of another variant', 'hexa-sort', 'hex', 'fit-hex-003'],
      [
        'a level of topology any of a variant that does not accept it',
        'hexa-fit',
        'hex',
        'fit-any-001',
      ],
    ] as const)(
      'should_answer_not_found_when_the_request_names_%s',
      async (_name, gameId, topology, levelId) => {
        // Arrange
        const leaderboard = new LeaderboardTestApi()
          .givenAPublishedLevel('fit-hex-003', 'hexa-fit', 'hex')
          .givenAPublishedLevel('fit-square-001', 'hexa-fit', 'square')
          .givenAPublishedLevel('fit-any-001', 'hexa-fit', 'any');

        // Act
        await leaderboard.whenTheRankingIsAsked({ gameId, topology, levelId });

        // Assert
        leaderboard.thenItIsRejectedWith(NotFoundError);
      },
    );

    it('should_answer_the_ranking_when_a_hexa_sort_level_of_topology_any_is_asked_with_a_topology', async () => {
      // Arrange
      const leaderboard = new LeaderboardTestApi().givenAPublishedLevel(
        'sort-any-002',
        'hexa-sort',
        'any',
      );

      // Act: a level for any topology has a ranking per topology (RN-COM-75)
      await leaderboard.whenTheRankingIsAsked({
        gameId: 'hexa-sort',
        topology: 'square',
        levelId: 'sort-any-002',
      });

      // Assert
      leaderboard.thenTheKindIs('sortLevel');
    });
  });
  describe('D-261 · a fifth variant is ranked without changing the use case (api #93)', () => {
    it('should_rank_by_the_rule_of_the_new_variant_when_one_of_its_levels_is_asked', async () => {
      // Arrange: the Sort rule would put Ana first for her fewer moves; the fifth variant orders only by score
      const leaderboard = new LeaderboardTestApi().givenAFifthVariant().givenTheBestAttempts(
        BestAttemptMother.sortLevel({
          name: 'Ana',
          moves: 1,
          score: 10,
          scope: FIFTH_ANY_001_ON_HEX,
        }),
        BestAttemptMother.sortLevel({
          name: 'Beto',
          moves: 9,
          score: 20,
          scope: FIFTH_ANY_001_ON_HEX,
        }),
      );

      // Act
      await leaderboard.whenTheRankingIsAsked({ ...FIFTH_ANY_001_ON_HEX, userId: 'ana' });

      // Assert
      leaderboard.thenTheAnswerIs({
        ...FIFTH_ANY_001_ON_HEX,
        kind: 'sortLevel',
        total: 2,
        limit: 20,
        offset: 0,
        entries: [
          { rank: 1, displayName: 'Beto', score: 20 },
          { rank: 2, displayName: 'Ana', score: 10 },
        ],
        me: { rank: 2, displayName: 'Ana', score: 10 },
      });
    });

    it('should_answer_the_global_ranking_of_the_new_variant_when_no_level_is_asked', async () => {
      // Arrange
      const leaderboard = new LeaderboardTestApi().givenAFifthVariant();

      // Act
      await leaderboard.whenTheRankingIsAsked({ ...FIFTH_ANY_001_ON_HEX, levelId: null });

      // Assert
      leaderboard.thenTheKindIs('levelsGlobal');
    });

    it('should_answer_the_ranking_when_a_level_of_topology_any_of_the_new_variant_is_asked_with_a_topology (RN-COM-75)', async () => {
      // Arrange: `fifth-any-001` is published with topology `any`
      const leaderboard = new LeaderboardTestApi().givenAFifthVariant();

      // Act
      await leaderboard.whenTheRankingIsAsked({ ...FIFTH_ANY_001_ON_HEX, topology: 'square' });

      // Assert
      leaderboard.thenTheKindIs('sortLevel');
      leaderboard.thenTheTotalIs(0);
    });
  });
});
