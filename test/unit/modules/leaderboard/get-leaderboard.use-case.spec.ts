import { beforeEach, describe, expect, it } from '@jest/globals';
import { NotFoundError, ValidationError } from '../../../../src/common/domain/domain-error.js';
import type { RankingScope } from '../../../../src/modules/leaderboard/application/best-attempt-reader.js';
import { GetLeaderboardPageUseCase } from '../../../../src/modules/leaderboard/application/get-leaderboard-page.use-case.js';
import { GetLeaderboardUseCase } from '../../../../src/modules/leaderboard/application/get-leaderboard.use-case.js';
import {
  InMemoryBestAttemptReader,
  type StoredResult,
} from '../../../support/in-memory-best-attempt-reader.js';
import { InMemoryLevelCatalog } from '../../../support/fake-level-catalog.js';

const FIT_HEX_003: RankingScope = { gameId: 'hexa-fit', topology: 'hex', levelId: 'fit-hex-003' };
const LINES_HEX: RankingScope = { gameId: 'hexa-lines', topology: 'hex', levelId: null };

function fit(
  userId: string,
  displayName: string,
  stars: number,
  timeMs: number,
  moves: number,
): StoredResult {
  return {
    scope: FIT_HEX_003,
    userId,
    displayName,
    stars,
    timeMs,
    moves,
    achievedAt: '2026-11-20T10:00:00Z',
  };
}

function lines(userId: string, displayName: string, score: number): StoredResult {
  return { scope: LINES_HEX, userId, displayName, score, achievedAt: '2026-11-20T10:00:00Z' };
}

/** E-COM-3, Hexa Fit level 3. */
const E_COM_3_FIT = [
  fit('ana', 'Ana', 3, 50000, 4),
  fit('beto', 'Beto', 3, 50000, 3),
  fit('caro', 'Caro', 2, 30000, 6),
];

const CATALOG = new InMemoryLevelCatalog({
  'fit-hex-003': { gameId: 'hexa-fit', topology: 'hex' },
  'fit-square-001': { gameId: 'hexa-fit', topology: 'square' },
  'sort-any-002': { gameId: 'hexa-sort', topology: 'any' },
});

describe('API-04 · GetLeaderboardUseCase', () => {
  let reader: InMemoryBestAttemptReader;
  let leaderboard: GetLeaderboardUseCase;

  beforeEach(() => {
    reader = new InMemoryBestAttemptReader([
      ...E_COM_3_FIT,
      lines('ana', 'Ana', 860),
      lines('beto', 'Beto', 1240),
    ]);
    leaderboard = new GetLeaderboardUseCase(new GetLeaderboardPageUseCase(reader), reader, CATALOG);
  });

  describe('E-COM-3 · the page of a ranking by level', () => {
    it('should_answer_the_page_of_the_example_when_the_ranking_of_a_hexa_fit_level_is_asked', async () => {
      // Act
      const page = await leaderboard.execute({
        ...FIT_HEX_003,
        limit: 20,
        offset: 0,
        userId: 'ana',
      });

      // Assert
      expect(page).toEqual({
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
      // Act: a page of one entry, and Caro is third
      const page = await leaderboard.execute({
        ...FIT_HEX_003,
        limit: 1,
        offset: 0,
        userId: 'caro',
      });

      // Assert
      expect(page.entries).toHaveLength(1);
      expect(page.me).toEqual({ rank: 3, displayName: 'Caro', stars: 2, timeMs: 30000, moves: 6 });
    });

    it('should_answer_no_own_position_when_the_request_has_no_user', async () => {
      // Act
      const page = await leaderboard.execute({ ...FIT_HEX_003, limit: 20, offset: 0 });

      // Assert
      expect(page.me).toBeNull();
    });

    it('should_answer_no_own_position_when_the_user_has_no_result_in_that_ranking', async () => {
      // Act
      const page = await leaderboard.execute({
        ...FIT_HEX_003,
        limit: 20,
        offset: 0,
        userId: 'dani',
      });

      // Assert
      expect(page.me).toBeNull();
    });
  });

  describe('RN-COM-100 · the ranking of the variant and the topology', () => {
    it('should_answer_the_records_when_the_variant_has_no_levels', async () => {
      // Act
      const page = await leaderboard.execute({ ...LINES_HEX, limit: 20, offset: 0 });

      // Assert
      expect(page.kind).toBe('highScore');
      expect(page.levelId).toBeNull();
      expect(page.entries).toEqual([
        { rank: 1, displayName: 'Beto', score: 1240 },
        { rank: 2, displayName: 'Ana', score: 860 },
      ]);
    });

    it('should_answer_an_empty_page_when_nobody_has_a_result_in_that_topology', async () => {
      // Act
      const page = await leaderboard.execute({
        ...LINES_HEX,
        topology: 'tri',
        limit: 20,
        offset: 0,
      });

      // Assert
      expect(page.total).toBe(0);
      expect(page.entries).toEqual([]);
    });

    it('should_skip_the_first_positions_when_an_offset_is_asked', async () => {
      // Act
      const page = await leaderboard.execute({ ...FIT_HEX_003, limit: 2, offset: 1 });

      // Assert: the ranks stay the ones of the whole ranking
      expect(page.total).toBe(3);
      expect(page.entries.map((entry) => entry.rank)).toEqual([2, 3]);
    });
  });

  describe('the level of the request', () => {
    it('should_reject_the_request_when_a_variant_without_levels_is_asked_for_a_level', async () => {
      // Act + Assert
      await expect(
        leaderboard.execute({ ...LINES_HEX, levelId: 'fit-hex-003', limit: 20, offset: 0 }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it.each([
      ['a level that is not published', 'hexa-fit', 'hex', 'fit-hex-999'],
      ['a level of another topology', 'hexa-fit', 'hex', 'fit-square-001'],
      ['a level of another variant', 'hexa-sort', 'hex', 'fit-hex-003'],
    ] as const)(
      'should_answer_not_found_when_the_request_names_%s',
      async (_name, gameId, topology, levelId) => {
        // Act + Assert
        await expect(
          leaderboard.execute({ gameId, topology, levelId, limit: 20, offset: 0 }),
        ).rejects.toBeInstanceOf(NotFoundError);
      },
    );

    it('should_answer_the_ranking_when_a_hexa_sort_level_of_topology_any_is_asked_with_a_topology', async () => {
      // Act: a level for any topology has a ranking per topology (RN-COM-75)
      const page = await leaderboard.execute({
        gameId: 'hexa-sort',
        topology: 'square',
        levelId: 'sort-any-002',
        limit: 20,
        offset: 0,
      });

      // Assert
      expect(page.kind).toBe('sortLevel');
    });
  });
});
