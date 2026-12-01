import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { AppConfig } from '../../../src/common/config/app-config.js';
import type { RankingScope } from '../../../src/modules/leaderboard/application/best-attempt-reader.js';
import {
  EndlessRanking,
  FitLevelRanking,
  type IRankingPolicy,
  LevelsGlobalRanking,
  type RankedResult,
  SortLevelRanking,
} from '../../../src/modules/leaderboard/domain/ranking-policies.js';
import { PrismaBestAttemptReader } from '../../../src/modules/leaderboard/infrastructure/prisma-best-attempt-reader.js';
import { PrismaService } from '../../../src/prisma/prisma.service.js';
import { truncateAll } from '../../support/test-database.js';

const prisma = new PrismaService({ databaseUrl: process.env.DATABASE_URL ?? '' } as AppConfig);
const reader = new PrismaBestAttemptReader(prisma);

const FIT_HEX_003: RankingScope = { gameId: 'hexa-fit', topology: 'hex', levelId: 'fit-hex-003' };
const SORT_HEX_002: RankingScope = {
  gameId: 'hexa-sort',
  topology: 'hex',
  levelId: 'sort-any-002',
};
const LINES_HEX: RankingScope = { gameId: 'hexa-lines', topology: 'hex', levelId: null };
const FIT_GLOBAL_HEX: RankingScope = { gameId: 'hexa-fit', topology: 'hex', levelId: null };

const TIME = new Date('2026-11-20T10:00:00.000Z');

/** Creates a user and returns its id. The email is only in `users`; the reader must never read it. */
async function user(displayName: string): Promise<string> {
  const created = await prisma.user.create({
    data: {
      email: `${displayName.toLowerCase()}@example.com`,
      passwordHash: 'not-a-real-hash',
      displayName,
    },
  });
  return created.id;
}

async function attempt(
  userId: string,
  scope: RankingScope,
  values: { stars?: number; timeMs?: number; moves?: number; score?: number },
  achievedAt = TIME,
  levelId = scope.levelId ?? '',
): Promise<void> {
  await prisma.bestAttempt.create({
    data: {
      userId,
      gameId: scope.gameId,
      topology: scope.topology,
      levelId,
      ...values,
      achievedAt,
    },
  });
}

/** The names of a page, in order. */
async function namesOf(scope: RankingScope, policy: IRankingPolicy, limit = 100, offset = 0) {
  const { rows } = await reader.page(scope, policy, limit, offset);
  return rows.map((row) => row.displayName);
}

describe('API-04 · PrismaBestAttemptReader (PostgreSQL)', () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('E-COM-3 · the order of a ranking by level', () => {
    it('should_order_the_hexa_fit_level_like_the_example_when_the_three_players_have_a_best_attempt', async () => {
      // Arrange
      await attempt(await user('Ana'), FIT_HEX_003, { stars: 3, timeMs: 50000, moves: 4 });
      await attempt(await user('Beto'), FIT_HEX_003, { stars: 3, timeMs: 50000, moves: 3 });
      await attempt(await user('Caro'), FIT_HEX_003, { stars: 2, timeMs: 30000, moves: 6 });

      // Act
      const { total, rows } = await reader.page(FIT_HEX_003, new FitLevelRanking(), 20, 0);

      // Assert
      expect(total).toBe(3);
      expect(
        rows.map((row) => [
          row.rank,
          row.displayName,
          row.result.stars,
          row.result.timeMs,
          row.result.moves,
        ]),
      ).toEqual([
        [1, 'Beto', 3, 50000, 3],
        [2, 'Ana', 3, 50000, 4],
        [3, 'Caro', 2, 30000, 6],
      ]);
    });

    it('should_order_the_hexa_sort_level_like_the_example_when_the_three_players_have_a_best_attempt', async () => {
      // Arrange
      await attempt(await user('Ana'), SORT_HEX_002, { moves: 12, score: 240 });
      await attempt(await user('Beto'), SORT_HEX_002, { moves: 12, score: 265 });
      await attempt(await user('Caro'), SORT_HEX_002, { moves: 10, score: 224 });

      // Act + Assert
      expect(await namesOf(SORT_HEX_002, new SortLevelRanking())).toEqual(['Caro', 'Beto', 'Ana']);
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
        const stored: (RankedResult & { name: string })[] = [];
        for (let index = 0; index < 24; index += 1) {
          const values = {
            stars: 1 + (index % 3),
            timeMs: 1000 * (index % 2),
            moves: index % 4,
            score: 100 * (index % 3),
          };
          const achievedAt = new Date(TIME.getTime() + 60_000 * (index % 2));
          const name = `Player${String(index).padStart(2, '0')}`;
          const userId = await user(name);
          await attempt(userId, scope, values, achievedAt);
          stored.push({ name, userId, achievedAt: achievedAt.toISOString(), ...values });
        }

        // Act
        const names = await namesOf(scope, policy);

        // Assert
        expect(names).toEqual(
          [...stored].sort((a, b) => policy.compare(a, b)).map((row) => row.name),
        );
      },
    );
  });

  describe('RN-COM-104 · the global ranking of a variant with levels', () => {
    it('should_count_the_completed_levels_and_add_the_stars_when_the_variant_is_hexa_fit', async () => {
      // Arrange: Ana has two levels; Beto has one level with more stars; a record row never counts
      const ana = await user('Ana');
      const beto = await user('Beto');
      await attempt(ana, FIT_HEX_003, { stars: 1, timeMs: 1, moves: 1 });
      await attempt(ana, FIT_HEX_003, { stars: 2, timeMs: 1, moves: 1 }, TIME, 'fit-hex-004');
      await attempt(beto, FIT_HEX_003, { stars: 3, timeMs: 1, moves: 1 });

      // Act
      const { total, rows } = await reader.page(
        FIT_GLOBAL_HEX,
        new LevelsGlobalRanking(true),
        20,
        0,
      );

      // Assert
      expect(total).toBe(2);
      expect(
        rows.map((row) => [
          row.rank,
          row.displayName,
          row.result.completedLevels,
          row.result.totalStars,
        ]),
      ).toEqual([
        [1, 'Ana', 2, 3],
        [2, 'Beto', 1, 3],
      ]);
    });

    it('should_put_first_who_completed_the_levels_earlier_when_two_players_have_the_same_totals', async () => {
      // Arrange: the date of the totals is the last level that counts
      const ana = await user('Ana');
      const beto = await user('Beto');
      await attempt(
        ana,
        FIT_HEX_003,
        { stars: 3, timeMs: 1, moves: 1 },
        new Date('2026-11-20T09:00:00Z'),
      );
      await attempt(
        ana,
        FIT_HEX_003,
        { stars: 3, timeMs: 1, moves: 1 },
        new Date('2026-11-21T09:00:00Z'),
        'fit-hex-004',
      );
      await attempt(
        beto,
        FIT_HEX_003,
        { stars: 3, timeMs: 1, moves: 1 },
        new Date('2026-11-20T12:00:00Z'),
      );
      await attempt(
        beto,
        FIT_HEX_003,
        { stars: 3, timeMs: 1, moves: 1 },
        new Date('2026-11-20T13:00:00Z'),
        'fit-hex-004',
      );

      // Act + Assert: Beto finished both on the 20th, Ana on the 21st
      expect(await namesOf(FIT_GLOBAL_HEX, new LevelsGlobalRanking(true))).toEqual(['Beto', 'Ana']);
    });
  });

  describe('RN-COM-100 · only the results of the variant, the topology and the level', () => {
    it('should_leave_out_the_results_of_another_level_topology_or_variant_when_a_level_is_asked', async () => {
      // Arrange
      const ana = await user('Ana');
      await attempt(ana, FIT_HEX_003, { stars: 3, timeMs: 1, moves: 1 });
      await attempt(
        await user('Beto'),
        FIT_HEX_003,
        { stars: 3, timeMs: 1, moves: 1 },
        TIME,
        'fit-hex-004',
      );
      await attempt(
        await user('Caro'),
        { ...FIT_HEX_003, topology: 'square' },
        { stars: 3, timeMs: 1, moves: 1 },
      );
      await attempt(
        await user('Dani'),
        { ...SORT_HEX_002, levelId: 'fit-hex-003' },
        { moves: 1, score: 1 },
      );

      // Act + Assert
      expect(await namesOf(FIT_HEX_003, new FitLevelRanking())).toEqual(['Ana']);
    });
  });

  describe('D-46 · pages and the own position', () => {
    async function fiveRecords(): Promise<string[]> {
      const ids: string[] = [];
      for (const [name, score] of [
        ['Ana', 10],
        ['Beto', 50],
        ['Caro', 40],
        ['Dani', 30],
        ['Eli', 20],
      ] as const) {
        const id = await user(name);
        await attempt(id, LINES_HEX, { score });
        ids.push(id);
      }
      return ids;
    }

    it('should_answer_the_rows_after_the_offset_with_their_rank_in_the_whole_ranking_when_a_page_is_asked', async () => {
      // Arrange
      await fiveRecords();

      // Act
      const { total, rows } = await reader.page(LINES_HEX, new EndlessRanking(), 2, 2);

      // Assert
      expect(total).toBe(5);
      expect(rows.map((row) => [row.rank, row.displayName])).toEqual([
        [3, 'Dani'],
        [4, 'Eli'],
      ]);
    });

    it('should_answer_the_total_and_no_rows_when_the_offset_is_past_the_end', async () => {
      // Arrange
      await fiveRecords();

      // Act
      const page = await reader.page(LINES_HEX, new EndlessRanking(), 20, 50);

      // Assert
      expect(page).toEqual({ total: 5, rows: [] });
    });

    it('should_answer_the_position_of_a_user_in_the_whole_ranking_when_they_have_a_result', async () => {
      // Arrange: Ana is last
      const [ana] = await fiveRecords();

      // Act
      const own = await reader.positionOf(LINES_HEX, new EndlessRanking(), ana as string);

      // Assert
      expect(own).toEqual({
        rank: 5,
        displayName: 'Ana',
        result: expect.objectContaining({ userId: ana, score: 10, achievedAt: TIME.toISOString() }),
      });
    });

    it('should_answer_null_when_the_user_has_no_result_in_that_ranking', async () => {
      // Arrange
      await fiveRecords();
      const outsider = await user('Fede');

      // Act + Assert
      expect(await reader.positionOf(LINES_HEX, new EndlessRanking(), outsider)).toBeNull();
    });
  });

  describe('RN-COM-106 · never the email', () => {
    it('should_not_carry_the_email_in_any_row_when_a_page_is_read', async () => {
      // Arrange
      await attempt(await user('Ana'), LINES_HEX, { score: 10 });

      // Act
      const page = await reader.page(LINES_HEX, new EndlessRanking(), 20, 0);

      // Assert
      expect(JSON.stringify(page)).not.toContain('@example.com');
    });
  });
});
