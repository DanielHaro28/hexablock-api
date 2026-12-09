import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { ValidationError } from '../../../../src/common/domain/domain-error.js';
import {
  EndlessRanking,
  FitLevelRanking,
  type IRankingPolicy,
  LevelsGlobalRanking,
  RankingPolicies,
  SortLevelRanking,
} from '../../../../src/modules/leaderboard/domain/ranking-policies.js';
import type { StoredResult } from '../../../support/in-memory-best-attempt-reader.js';
import { BestAttemptMother } from '../../../support/mothers/best-attempt.mother.js';

const EXAMPLES = resolve(import.meta.dirname, '../../../../docs/contracts/examples');

function example(file: string): { entries: Record<string, unknown>[] } {
  return JSON.parse(readFileSync(resolve(EXAMPLES, file), 'utf8')) as {
    entries: Record<string, unknown>[];
  };
}

/** The ranking of `results` as the policy orders them, with the entries the contract shows. */
function rank(policy: IRankingPolicy, results: readonly StoredResult[]) {
  return [...results]
    .sort((a, b) => policy.compare(a, b))
    .map((row, index) => policy.toEntry(index + 1, row.displayName, row));
}

describe('E-COM-3 · the order of a ranking by level (RN-COM-102, 103)', () => {
  it('should_give_the_ranking_of_the_example_when_three_players_complete_a_hexa_fit_level', () => {
    // Arrange: the table of E-COM-3; Caro is faster but has fewer stars
    const players = [
      BestAttemptMother.fitLevel({ name: 'Ana', stars: 3, timeMs: 50000, moves: 4 }),
      BestAttemptMother.fitLevel({ name: 'Beto', stars: 3, timeMs: 50000, moves: 3 }),
      BestAttemptMother.fitLevel({ name: 'Caro', stars: 2, timeMs: 30000, moves: 6 }),
    ];

    // Act
    const entries = rank(new FitLevelRanking(), players);

    // Assert
    expect(entries).toEqual(example('E-COM-3.fit-level.leaderboard.json').entries);
  });

  it('should_give_the_ranking_of_the_example_when_three_players_complete_a_hexa_sort_level', () => {
    // Arrange: Caro uses fewer moves; the score only breaks the tie of Ana and Beto
    const players = [
      BestAttemptMother.sortLevel({ name: 'Ana', moves: 12, score: 240 }),
      BestAttemptMother.sortLevel({ name: 'Beto', moves: 12, score: 265 }),
      BestAttemptMother.sortLevel({ name: 'Caro', moves: 10, score: 224 }),
    ];

    // Act
    const entries = rank(new SortLevelRanking(), players);

    // Assert
    expect(entries).toEqual(example('E-COM-3.sort-level.leaderboard.json').entries);
  });
});

describe('RN-COM-101 · EndlessRanking', () => {
  it('should_put_the_highest_record_first_when_the_variant_has_no_levels', () => {
    // Arrange
    const players = [
      BestAttemptMother.record({ name: 'Ana', score: 860 }),
      BestAttemptMother.record({ name: 'Beto', score: 1240 }),
    ];

    // Act
    const entries = rank(new EndlessRanking(), players);

    // Assert
    expect(entries).toEqual([
      { rank: 1, displayName: 'Beto', score: 1240 },
      { rank: 2, displayName: 'Ana', score: 860 },
    ]);
  });
});

describe('RN-COM-104 · LevelsGlobalRanking', () => {
  it('should_order_by_completed_levels_and_then_by_total_stars_when_the_variant_is_hexa_fit', () => {
    // Arrange: Ana and Beto completed the same levels; Beto has more stars
    const players = [
      BestAttemptMother.levelsGlobal({ name: 'Ana', completedLevels: 5, totalStars: 11 }),
      BestAttemptMother.levelsGlobal({ name: 'Beto', completedLevels: 5, totalStars: 14 }),
      BestAttemptMother.levelsGlobal({ name: 'Caro', completedLevels: 7, totalStars: 9 }),
    ];

    // Act
    const entries = rank(new LevelsGlobalRanking(true), players);

    // Assert
    expect(entries).toEqual([
      { rank: 1, displayName: 'Caro', completedLevels: 7, totalStars: 9 },
      { rank: 2, displayName: 'Beto', completedLevels: 5, totalStars: 14 },
      { rank: 3, displayName: 'Ana', completedLevels: 5, totalStars: 11 },
    ]);
  });

  it('should_ignore_the_stars_and_not_show_them_when_the_variant_is_hexa_sort', () => {
    // Arrange: Hexa Sort has no stars; the totals are only there to prove they are not read
    const players = [
      BestAttemptMother.levelsGlobal({
        name: 'Ana',
        completedLevels: 5,
        totalStars: 99,
        achievedAt: '2026-11-20T12:00:00.000Z',
      }),
      BestAttemptMother.levelsGlobal({
        name: 'Beto',
        completedLevels: 5,
        totalStars: 0,
        achievedAt: '2026-11-20T09:00:00.000Z',
      }),
    ];

    // Act
    const entries = rank(new LevelsGlobalRanking(false), players);

    // Assert: same levels, so Beto is first because he got there earlier
    expect(entries).toEqual([
      { rank: 1, displayName: 'Beto', completedLevels: 5 },
      { rank: 2, displayName: 'Ana', completedLevels: 5 },
    ]);
  });
});

describe('RN-COM-105 · ties on every criterion', () => {
  it.each<[string, IRankingPolicy, (name: string, achievedAt: string) => StoredResult]>([
    [
      'highScore',
      new EndlessRanking(),
      (name, achievedAt) => BestAttemptMother.record({ name, achievedAt, score: 500 }),
    ],
    [
      'fitLevel',
      new FitLevelRanking(),
      (name, achievedAt) =>
        BestAttemptMother.fitLevel({ name, achievedAt, stars: 3, timeMs: 40000, moves: 5 }),
    ],
    [
      'sortLevel',
      new SortLevelRanking(),
      (name, achievedAt) => BestAttemptMother.sortLevel({ name, achievedAt, moves: 9, score: 300 }),
    ],
    [
      'levelsGlobal',
      new LevelsGlobalRanking(true),
      (name, achievedAt) =>
        BestAttemptMother.levelsGlobal({ name, achievedAt, completedLevels: 3, totalStars: 8 }),
    ],
  ])(
    'should_put_first_who_achieved_it_earlier_when_two_%s_results_tie',
    (_kind, policy, resultOf) => {
      // Arrange
      const later = resultOf('Ana', '2026-11-20T12:00:00.000Z');
      const earlier = resultOf('Beto', '2026-11-20T09:00:00.000Z');

      // Act
      const entries = rank(policy, [later, earlier]);

      // Assert
      expect(entries.map((entry) => entry.displayName)).toEqual(['Beto', 'Ana']);
    },
  );

  it('should_order_by_user_id_when_two_results_tie_also_on_the_date', () => {
    // Arrange: the positions must be unique and stable (ARQ-04-API §4)
    const policy = new EndlessRanking();
    const b = BestAttemptMother.record({ name: 'Beto', userId: 'b-user', score: 500 });
    const a = BestAttemptMother.record({ name: 'Ana', userId: 'a-user', score: 500 });

    // Act
    const entries = rank(policy, [b, a]);

    // Assert
    expect(entries.map((entry) => entry.displayName)).toEqual(['Ana', 'Beto']);
  });
});

describe('RN-COM-100 · RankingPolicies chooses the ranking of a request', () => {
  it.each([
    ['hexa-lines', null, 'highScore'],
    ['hexa-merge', null, 'highScore'],
    ['hexa-fit', 'fit-hex-001', 'fitLevel'],
    ['hexa-sort', 'sort-hex-001', 'sortLevel'],
    ['hexa-fit', null, 'levelsGlobal'],
    ['hexa-sort', null, 'levelsGlobal'],
  ] as const)('should_choose_%s_with_level_%s_as_%s', (gameId, levelId, kind) => {
    // Act
    const policy = RankingPolicies.for(gameId, levelId);

    // Assert
    expect(policy.kind).toBe(kind);
  });

  it('should_show_the_total_stars_only_when_the_global_ranking_is_of_hexa_fit', () => {
    // Act
    const fit = RankingPolicies.for('hexa-fit', null);
    const sort = RankingPolicies.for('hexa-sort', null);

    // Assert
    expect(fit.fields).toEqual(['completedLevels', 'totalStars']);
    expect(sort.fields).toEqual(['completedLevels']);
  });

  it.each(['hexa-lines', 'hexa-merge'] as const)(
    'should_reject_the_request_when_%s_is_asked_for_a_level',
    (gameId) => {
      // Act + Assert: a variant without levels has no ranking by level
      expect(() => RankingPolicies.for(gameId, 'fit-hex-001')).toThrow(ValidationError);
    },
  );

  it('should_point_to_the_level_id_when_a_variant_without_levels_is_asked_for_a_level', () => {
    // Act
    let error: unknown;
    try {
      RankingPolicies.for('hexa-lines', 'fit-hex-001');
    } catch (caught) {
      error = caught;
    }

    // Assert
    expect((error as ValidationError).errors).toEqual([
      { pointer: '/levelId', code: 'not-allowed' },
    ]);
  });
});
