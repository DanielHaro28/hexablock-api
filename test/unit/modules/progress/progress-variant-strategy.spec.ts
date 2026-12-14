import { describe, expect, it } from '@jest/globals';
import type {
  FitAttempt,
  HighScoreBest,
  SortAttempt,
} from '../../../../src/modules/progress/domain/progress.js';
import {
  FitVariantStrategy,
  HighScoreVariantStrategy,
  SortVariantStrategy,
} from '../../../../src/modules/progress/domain/progress-variant-strategy.js';

const ACHIEVED_AT = '2026-11-10T14:12:00Z';
const record = (score: number): HighScoreBest => ({ score, achievedAt: ACHIEVED_AT });
const fit = (stars: number, timeMs = 38000, moves = 3): FitAttempt => ({
  stars,
  timeMs,
  moves,
  achievedAt: ACHIEVED_AT,
});
const sort = (moves: number, score: number): SortAttempt => ({
  moves,
  score,
  achievedAt: ACHIEVED_AT,
});

describe('RN-COM-101 · HighScoreVariantStrategy (Hexa Lines, Hexa Merge)', () => {
  const strategy = new HighScoreVariantStrategy(1000);

  it('should_order_by_the_score_descending_when_the_key_of_a_record_is_asked', () => {
    // Act
    const key = strategy.sortKey(record(1240));

    // Assert: the smaller key is the better result
    expect(key).toEqual([-1240]);
  });

  it.each([0, 500, 1000])('should_accept_the_record_when_the_score_is_%s', (score) => {
    // Act + Assert
    expect(strategy.isPlausible(record(score))).toBe(true);
  });

  it.each([-1, 1001, 1.5])('should_reject_the_record_when_the_score_is_%s', (score) => {
    // Act + Assert
    expect(strategy.isPlausible(record(score))).toBe(false);
  });

  it('should_reject_the_result_when_it_has_no_score', () => {
    // Act + Assert
    expect(strategy.isPlausible(fit(3))).toBe(false);
  });

  it('should_fill_only_the_score_column_when_the_best_attempt_is_stored', () => {
    // Act
    const columns = strategy.toBestAttemptColumns(record(700));

    // Assert
    expect(columns).toEqual({ score: 700 });
  });

  it('should_not_accept_the_topology_any_when_the_variant_has_no_levels', () => {
    // Act + Assert
    expect(strategy.acceptsAnyTopology).toBe(false);
  });
});

describe('RN-COM-102 · FitVariantStrategy (Hexa Fit)', () => {
  const strategy = new FitVariantStrategy();

  it('should_order_by_stars_desc_then_time_asc_then_moves_asc_when_the_key_of_an_attempt_is_asked', () => {
    // Act
    const key = strategy.sortKey(fit(3, 38000, 4));

    // Assert
    expect(key).toEqual([-3, 38000, 4]);
  });

  it.each([1, 2, 3])('should_accept_the_attempt_when_the_stars_are_%s', (stars) => {
    // Act + Assert
    expect(strategy.isPlausible(fit(stars))).toBe(true);
  });

  it.each([0, 4, -1, 1.5])('should_reject_the_attempt_when_the_stars_are_%s', (stars) => {
    // Act + Assert
    expect(strategy.isPlausible(fit(stars))).toBe(false);
  });

  it('should_reject_the_result_when_it_has_a_score_and_no_stars', () => {
    // Act + Assert: a Hexa Fit result has stars, never a bare score
    expect(strategy.isPlausible(record(10))).toBe(false);
  });

  it('should_fill_the_stars_time_and_moves_columns_when_the_best_attempt_is_stored', () => {
    // Act
    const columns = strategy.toBestAttemptColumns(fit(2, 41000, 5));

    // Assert
    expect(columns).toEqual({ stars: 2, timeMs: 41000, moves: 5 });
  });

  it('should_not_accept_the_topology_any_when_the_variant_is_hexa_fit (RN-COM-75)', () => {
    // Act + Assert
    expect(strategy.acceptsAnyTopology).toBe(false);
  });

  it('should_accept_timeMs_and_moves_at_2147483647_when_within_int32', () => {
    // Act + Assert
    expect(strategy.isPlausible(fit(3, 2_147_483_647, 2_147_483_647))).toBe(true);
  });

  it.each([
    ['timeMs', fit(3, 2_147_483_648, 3)],
    ['moves', fit(3, 38000, 2_147_483_648)],
  ])('should_reject_the_attempt_when_%s_is_2147483648', (_label, attempt) => {
    // Act + Assert
    expect(strategy.isPlausible(attempt)).toBe(false);
  });
});

describe('RN-COM-103 · SortVariantStrategy (Hexa Sort, D-04)', () => {
  const strategy = new SortVariantStrategy(1000);

  it('should_order_by_moves_asc_then_score_desc_when_the_key_of_an_attempt_is_asked', () => {
    // Act
    const key = strategy.sortKey(sort(8, 90));

    // Assert
    expect(key).toEqual([8, -90]);
  });

  it.each([0, 1000])('should_accept_the_attempt_when_the_score_is_%s', (score) => {
    // Act + Assert
    expect(strategy.isPlausible(sort(5, score))).toBe(true);
  });

  it.each([-5, 1001])('should_reject_the_attempt_when_the_score_is_%s', (score) => {
    // Act + Assert
    expect(strategy.isPlausible(sort(5, score))).toBe(false);
  });

  it('should_fill_the_moves_and_score_columns_when_the_best_attempt_is_stored', () => {
    // Act
    const columns = strategy.toBestAttemptColumns(sort(6, 120));

    // Assert
    expect(columns).toEqual({ moves: 6, score: 120 });
  });

  it('should_accept_the_topology_any_when_the_variant_is_hexa_sort (RN-COM-75, D-260)', () => {
    // Act + Assert
    expect(strategy.acceptsAnyTopology).toBe(true);
  });

  it('should_accept_moves_at_2147483647_when_within_int32', () => {
    // Act + Assert
    expect(strategy.isPlausible(sort(2_147_483_647, 100))).toBe(true);
  });

  it('should_reject_the_attempt_when_moves_is_2147483648', () => {
    // Act + Assert
    expect(strategy.isPlausible(sort(2_147_483_648, 100))).toBe(false);
  });
});
