import { describe, expect, it } from '@jest/globals';
import {
  economyConfig,
  levelReward,
  recordReward,
} from '../../../../src/modules/wallet/domain/economy.js';
import {
  rewardOf,
  type LevelEntitlement,
} from '../../../../src/modules/wallet/domain/reward-policy.js';
import { Wallet } from '../../../../src/modules/wallet/domain/wallet.js';
import { EconomyMother } from '../../../support/mothers/economy.mother.js';
import { ProgressMother } from '../../../support/mothers/progress.mother.js';
import { ShopMother } from '../../../support/mothers/shop.mother.js';
import { SpendEntryMother } from '../../../support/mothers/spend-entry.mother.js';

// The honey is a pure function of the progress, the level definitions and the configuration (RN-ECO-10, D-274), so
// it is called directly with the real configuration of `prisma/seed/economy/` (ESTRATEGIA-PRUEBAS §5.1). These are
// the same examples the app's `reward_policy_test.dart` runs: both sides must give exactly the same honey.

/** The real configuration with another starting gift, so a test sees only the part it is about. */
const withGift = (startingGift: number) =>
  economyConfig({ ...EconomyMother.config(), startingGift });

describe('E-ECO-1 · earned honey from consolidated progress (RN-ECO-10, 11)', () => {
  it('should_earn_134_jars_when_the_profile_of_the_example_is_added_up', () => {
    // Arrange
    const progress = EconomyMother.eco1Profile();

    // Act
    const earnings = rewardOf(progress, EconomyMother.eco1Levels(), EconomyMother.config());

    // Assert
    expect(earnings.earned).toBe(134);
  });

  it('should_give_one_bomb_when_the_lines_record_is_12850', () => {
    // Arrange
    const progress = EconomyMother.eco1Profile();

    // Act
    const earnings = rewardOf(progress, EconomyMother.eco1Levels(), EconomyMother.config());

    // Assert
    expect(earnings.gifts).toEqual(new Map([[EconomyMother.linesBomb, 1]]));
  });
});

describe('E-ECO-4 · repeating a level earns nothing, improving it does (RN-ECO-12)', () => {
  it('should_earn_the_same_134_when_a_level_is_completed_again_with_fewer_moves', () => {
    // Arrange
    const progress = EconomyMother.eco1Profile({ s1Moves: 1 });

    // Act
    const earnings = rewardOf(progress, EconomyMother.eco1Levels(), EconomyMother.config());

    // Assert
    expect(earnings.earned).toBe(134);
  });

  it('should_earn_139_when_a_level_gets_one_more_star', () => {
    // Arrange
    const progress = EconomyMother.eco1Profile({ f1Stars: 3 });

    // Act
    const earnings = rewardOf(progress, EconomyMother.eco1Levels(), EconomyMother.config());

    // Assert
    expect(earnings.earned).toBe(139);
  });
});

describe('E-ECO-5 · an achievement grants a free power (RN-ECO-14)', () => {
  const fifth = EconomyMother.sortLevel('sort-hex-005', { goals: 1, order: 5 });

  it('should_give_one_sort_hammer_when_the_fifth_level_of_sort_is_completed', () => {
    // Arrange
    const progress = [ProgressMother.sort({ 'sort-hex-005': {} })];

    // Act
    const earnings = rewardOf(progress, [fifth], EconomyMother.config());

    // Assert
    expect(earnings.gifts).toEqual(new Map([[EconomyMother.sortHammer, 1]]));
  });

  it('should_give_it_once_when_the_fifth_level_is_completed_in_two_shapes', () => {
    // Arrange
    const progress = [
      ProgressMother.joined(
        ProgressMother.sort({ 'sort-hex-005': {} }),
        ProgressMother.sort({ 'sort-hex-005': {} }, 'square'),
      ),
    ];

    // Act
    const earnings = rewardOf(progress, [fifth], EconomyMother.config());

    // Assert
    expect(earnings.gifts).toEqual(new Map([[EconomyMother.sortHammer, 1]]));
  });

  it('should_give_nothing_when_the_fifth_level_is_not_completed', () => {
    // Arrange
    const progress = [ProgressMother.sort({ [EconomyMother.s1]: {} })];

    // Act
    const earnings = rewardOf(
      progress,
      [...EconomyMother.eco1Levels(), fifth],
      EconomyMother.config(),
    );

    // Assert
    expect(earnings.gifts.size).toBe(0);
  });

  it('should_give_nothing_when_the_definition_of_the_completed_level_is_missing', () => {
    // Arrange
    const progress = [ProgressMother.sort({ 'sort-hex-005': {} })];

    // Act
    const earnings = rewardOf(progress, [], EconomyMother.config());

    // Assert
    expect(earnings.gifts.size).toBe(0);
  });
});

describe('RN-ECO-11 · the reward table', () => {
  it('should_earn_the_starting_gift_of_50_when_the_profile_has_no_progress', () => {
    // Act
    const earnings = rewardOf([], EconomyMother.eco1Levels(), EconomyMother.config());

    // Assert
    expect(earnings).toEqual(EconomyMother.earnings(50));
  });

  it('should_earn_at_most_the_cap_of_25_when_the_record_is_very_high', () => {
    // Arrange
    const progress = [ProgressMother.record({ gameId: 'hexa-merge', score: 99000 })];

    // Act
    const earnings = rewardOf(progress, [], withGift(0));

    // Assert
    expect(earnings.earned).toBe(25);
  });

  it('should_earn_10_plus_its_goals_when_a_sort_level_is_completed', () => {
    // Arrange
    const progress = [ProgressMother.sort({ [EconomyMother.s1]: {} })];

    // Act
    const earnings = rewardOf(
      progress,
      [EconomyMother.sortLevel(EconomyMother.s1, { goals: 4 })],
      withGift(0),
    );

    // Assert
    expect(earnings.earned).toBe(14);
  });

  it.each([0, -2, 1.5, '3', null])(
    'should_count_no_goals_when_the_goals_of_the_level_are_%p',
    (goals) => {
      // Arrange
      const progress = [ProgressMother.sort({ [EconomyMother.s1]: {} })];

      // Act
      const earnings = rewardOf(
        progress,
        [EconomyMother.sortLevel(EconomyMother.s1, { goals })],
        withGift(0),
      );

      // Assert
      expect(earnings.earned).toBe(10);
    },
  );

  it('should_earn_only_the_level_part_when_its_definition_is_missing', () => {
    // Arrange
    const progress = [ProgressMother.sort({ 'sort-hex-099': {} })];

    // Act
    const earnings = rewardOf(progress, EconomyMother.eco1Levels(), withGift(0));

    // Assert
    expect(earnings.earned).toBe(10);
  });

  it('should_earn_nothing_when_the_game_has_no_reward', () => {
    // Arrange
    const config = economyConfig({ ...withGift(0), rewards: new Map() });

    // Act
    const earnings = rewardOf(EconomyMother.eco1Profile(), EconomyMother.eco1Levels(), config);

    // Assert
    expect(earnings.earned).toBe(0);
  });

  it('should_fail_when_the_reward_does_not_match_the_progress', () => {
    // Arrange
    const config = economyConfig({
      ...EconomyMother.config(),
      rewards: new Map([['hexa-lines', levelReward({ perLevel: 10 })]]),
    });

    // Act
    const earn = () => rewardOf([ProgressMother.record()], [], config);

    // Assert
    expect(earn).toThrow(Error);
  });

  it('should_fail_when_a_record_reward_meets_levels', () => {
    // Arrange
    const config = economyConfig({
      ...EconomyMother.config(),
      rewards: new Map([['hexa-fit', recordReward({ divisor: 1000, cap: 25 })]]),
    });

    // Act
    const earn = () => rewardOf([ProgressMother.fit()], [], config);

    // Assert
    expect(earn).toThrow(Error);
  });
});

describe('RN-ECO-14 · achievements of a record', () => {
  it('should_give_one_free_use_when_a_record_reaches_5000', () => {
    // Arrange
    const progress = [ProgressMother.record({ gameId: 'hexa-merge', score: 5000 })];

    // Act
    const earnings = rewardOf(progress, [], EconomyMother.config());

    // Assert
    expect(earnings.gifts).toEqual(new Map([['merge-broom', 1]]));
  });

  it('should_give_nothing_when_the_record_is_below_5000', () => {
    // Arrange
    const progress = [ProgressMother.record({ gameId: 'hexa-merge', score: 4999 })];

    // Act
    const earnings = rewardOf(progress, [], EconomyMother.config());

    // Assert
    expect(earnings.gifts.size).toBe(0);
  });
});

describe('RN-COM-74, RN-ECO-12, RN-ECO-14 · preserved entitlements on catalog updates', () => {
  const progress = [ProgressMother.sort({ 'sort-any-005': {} }, 'any')];
  const entitlement: LevelEntitlement = {
    gameId: 'hexa-sort',
    topology: 'any',
    levelId: 'sort-any-005',
    orders: [5],
    variant: { goals: 5, palette: ['red', 'green', 'blue'] },
  };

  it('should_preserve_65_earned_honey_when_goals_drop_from_5_to_2_with_entitlement', () => {
    // Arrange
    const levels = [EconomyMother.sortLevel('sort-any-005', { goals: 2, order: 5 })];

    // Act
    const earnings = rewardOf(progress, levels, EconomyMother.config(), [entitlement]);

    // Assert
    expect(earnings.earned).toBe(65);
  });

  it('should_increase_earned_honey_to_68_when_goals_rise_from_5_to_8_with_entitlement', () => {
    // Arrange
    const levels = [EconomyMother.sortLevel('sort-any-005', { goals: 8, order: 5 })];

    // Act
    const earnings = rewardOf(progress, levels, EconomyMother.config(), [entitlement]);

    // Assert
    expect(earnings.earned).toBe(68);
  });

  it('should_preserve_sort_hammer_gift_when_level_order_changes_from_5_to_6_with_entitlement', () => {
    // Arrange
    const levels = [EconomyMother.sortLevel('sort-any-005', { goals: 5, order: 6 })];

    // Act
    const earnings = rewardOf(progress, levels, EconomyMother.config(), [entitlement]);

    // Assert
    expect(earnings.gifts).toEqual(new Map([[EconomyMother.sortHammer, 1]]));
  });

  it('should_keep_sort_hammer_inventory_at_0_instead_of_minus_1_when_spent_before_order_change', () => {
    // Arrange
    const levels = [EconomyMother.sortLevel('sort-any-005', { goals: 5, order: 6 })];
    const entries = [SpendEntryMother.powerFromInventory(EconomyMother.sortHammer)];

    // Act
    const earnings = rewardOf(progress, levels, EconomyMother.config(), [entitlement]);
    const wallet = Wallet.of({ earnings, entries, catalog: ShopMother.catalog() });

    // Assert
    expect(wallet.units(EconomyMother.sortHammer)).toBe(0);
  });
});
