import { describe, expect, it } from '@jest/globals';
import type { GameId, Section } from '../../../../src/modules/progress/domain/progress.js';
import { PlausibilityPolicy } from '../../../../src/modules/progress/domain/plausibility-policy.js';
import {
  DEFAULT_SCORE_CAPS,
  ProgressVariantRegistry,
} from '../../../../src/modules/progress/domain/progress-variant-registry.js';
import { ProgressMother } from '../../../support/mothers/progress.mother.js';

const NOW = new Date('2026-11-25T12:00:00Z');
const policy = new PlausibilityPolicy(ProgressVariantRegistry.withCaps(DEFAULT_SCORE_CAPS));

/** The sections of a Hexa Fit level with these stars and date. */
const fit = (stars: number, achievedAt = '2026-11-25T11:00:00Z') =>
  ProgressMother.fit({ 'fit-hex-001': { stars, achievedAt } }).sections;

/** The sections of a Hexa Sort level with this score. */
const sort = (score: number) => ProgressMother.sort({ 'sort-hex-001': { score } }).sections;

/** The sections of a record with this score and date. */
const record = (score: number, achievedAt = '2026-11-25T11:00:00Z') =>
  ProgressMother.record({ score, achievedAt }).sections;

describe('SEC-API-06 · PlausibilityPolicy (RN-COM-108)', () => {
  describe('stars of Hexa Fit', () => {
    it.each([1, 2, 3])('should_accept_the_result_when_the_stars_are_%s', (stars) => {
      // Act + Assert
      expect(policy.isPlausible('hexa-fit', fit(stars), NOW)).toBe(true);
    });

    it.each([0, 4, -1, 1.5])('should_reject_the_result_when_the_stars_are_%s', (stars) => {
      // Act + Assert
      expect(policy.isPlausible('hexa-fit', fit(stars), NOW)).toBe(false);
    });
  });

  describe('score under the cap of the variant', () => {
    it.each<[GameId, Readonly<Record<string, Section>>]>([
      ['hexa-lines', record(DEFAULT_SCORE_CAPS['hexa-lines'])],
      ['hexa-merge', record(DEFAULT_SCORE_CAPS['hexa-merge'])],
      ['hexa-sort', sort(DEFAULT_SCORE_CAPS['hexa-sort'])],
      ['hexa-lines', record(0)],
    ])('should_accept_the_result_when_the_score_is_at_the_cap_or_zero (%s)', (gameId, sections) => {
      // Act + Assert
      expect(policy.isPlausible(gameId, sections, NOW)).toBe(true);
    });

    it.each<[GameId, Readonly<Record<string, Section>>]>([
      ['hexa-lines', record(DEFAULT_SCORE_CAPS['hexa-lines'] + 1)],
      ['hexa-merge', record(DEFAULT_SCORE_CAPS['hexa-merge'] + 1)],
      ['hexa-sort', sort(DEFAULT_SCORE_CAPS['hexa-sort'] + 1)],
      ['hexa-lines', record(-1)],
      ['hexa-sort', sort(-5)],
    ])(
      'should_reject_the_result_when_the_score_is_above_the_cap_or_negative (%s)',
      (gameId, sections) => {
        // Act + Assert
        expect(policy.isPlausible(gameId, sections, NOW)).toBe(false);
      },
    );

    it('should_use_the_cap_it_was_given_when_the_policy_is_configured', () => {
      // Arrange
      const strict = new PlausibilityPolicy(
        ProgressVariantRegistry.withCaps({ ...DEFAULT_SCORE_CAPS, 'hexa-lines': 100 }),
      );

      // Act + Assert
      expect(strict.isPlausible('hexa-lines', record(100), NOW)).toBe(true);
      expect(strict.isPlausible('hexa-lines', record(101), NOW)).toBe(false);
    });
  });

  describe('date of the result', () => {
    it('should_accept_the_result_when_the_date_is_in_the_past', () => {
      // Act + Assert
      expect(policy.isPlausible('hexa-fit', fit(2, '2026-01-01T00:00:00Z'), NOW)).toBe(true);
    });

    it('should_accept_the_result_when_the_date_is_within_five_minutes_of_the_future', () => {
      // Arrange: clocks are never exact
      const almost = '2026-11-25T12:05:00Z';

      // Act + Assert
      expect(policy.isPlausible('hexa-fit', fit(2, almost), NOW)).toBe(true);
    });

    it('should_reject_the_result_when_the_date_is_more_than_five_minutes_in_the_future', () => {
      // Arrange
      const tooLate = '2026-11-25T12:05:01Z';

      // Act + Assert
      expect(policy.isPlausible('hexa-fit', fit(2, tooLate), NOW)).toBe(false);
      expect(policy.isPlausible('hexa-lines', record(10, tooLate), NOW)).toBe(false);
    });

    it('should_reject_the_result_when_the_date_cannot_be_read', () => {
      // Act + Assert
      expect(policy.isPlausible('hexa-fit', fit(2, 'tomorrow'), NOW)).toBe(false);
    });
  });

  describe('every section and level is checked', () => {
    it('should_reject_the_whole_update_when_one_level_among_many_is_not_plausible', () => {
      // Arrange: fit-hex-001 is fine, fit-hex-002 has 4 stars
      const sections = ProgressMother.fit({
        'fit-hex-001': { stars: 3 },
        'fit-hex-002': { stars: 4 },
      }).sections;

      // Act + Assert
      expect(policy.isPlausible('hexa-fit', sections, NOW)).toBe(false);
    });

    it('should_reject_the_whole_update_when_a_second_topology_is_not_plausible', () => {
      // Arrange
      const sections = {
        ...record(10),
        ...ProgressMother.record({ topology: 'square', score: -1 }).sections,
      };

      // Act + Assert
      expect(policy.isPlausible('hexa-lines', sections, NOW)).toBe(false);
    });
  });

  describe('int32 bounds on timeMs and moves (RN-COM-108)', () => {
    const INT32_MAX = 2_147_483_647;
    const INT32_OVERFLOW = 2_147_483_648;

    it('should_accept_2147483647_for_fit_timeMs_and_moves_and_sort_moves', () => {
      // Arrange
      const fitSections = ProgressMother.fit({
        'fit-hex-001': { timeMs: INT32_MAX, moves: INT32_MAX, achievedAt: '2026-11-25T11:00:00Z' },
      }).sections;
      const sortSections = ProgressMother.sort({
        'sort-hex-001': { moves: INT32_MAX, achievedAt: '2026-11-25T11:00:00Z' },
      }).sections;

      // Act + Assert
      expect(policy.isPlausible('hexa-fit', fitSections, NOW)).toBe(true);
      expect(policy.isPlausible('hexa-sort', sortSections, NOW)).toBe(true);
    });

    it.each<[string, GameId, Readonly<Record<string, Section>>]>([
      [
        'fit timeMs = 2147483648',
        'hexa-fit',
        ProgressMother.fit({
          'fit-hex-001': { timeMs: INT32_OVERFLOW, achievedAt: '2026-11-25T11:00:00Z' },
        }).sections,
      ],
      [
        'fit ranked timeMs = 2147483648',
        'hexa-fit',
        ProgressMother.fitWithPowers(
          { 'fit-hex-001': { timeMs: 1000, achievedAt: '2026-11-25T11:00:00Z' } },
          { 'fit-hex-001': { timeMs: INT32_OVERFLOW, achievedAt: '2026-11-25T11:00:00Z' } },
        ).sections,
      ],
      [
        'fit moves = 2147483648',
        'hexa-fit',
        ProgressMother.fit({
          'fit-hex-001': { moves: INT32_OVERFLOW, achievedAt: '2026-11-25T11:00:00Z' },
        }).sections,
      ],
      [
        'sort moves = 2147483648',
        'hexa-sort',
        ProgressMother.sort({
          'sort-hex-001': { moves: INT32_OVERFLOW, achievedAt: '2026-11-25T11:00:00Z' },
        }).sections,
      ],
      [
        'sort ranked moves = 2147483648',
        'hexa-sort',
        ProgressMother.sortWithPowers(
          { 'sort-hex-001': { moves: 5, achievedAt: '2026-11-25T11:00:00Z' } },
          { 'sort-hex-001': { moves: INT32_OVERFLOW, achievedAt: '2026-11-25T11:00:00Z' } },
        ).sections,
      ],
    ])('should_reject_when_%s', (_label, gameId, sections) => {
      // Act + Assert
      expect(policy.isPlausible(gameId, sections, NOW)).toBe(false);
    });
  });
});
