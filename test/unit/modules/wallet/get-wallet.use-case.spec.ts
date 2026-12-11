import { describe, it } from '@jest/globals';
import { WalletTestApi } from '../../../support/api/wallet.test-api.js';
import { EconomyMother } from '../../../support/mothers/economy.mother.js';
import { ProgressMother } from '../../../support/mothers/progress.mother.js';
import { ShopMother } from '../../../support/mothers/shop.mother.js';
import { SpendEntryMother } from '../../../support/mothers/spend-entry.mother.js';
import { WalletMother } from '../../../support/mothers/wallet.mother.js';

describe('RN-ECO-31 · GetWalletUseCase', () => {
  it('should_compute_134_jars_and_the_bomb_of_the_record_when_the_user_has_the_profile_of_E-ECO-1', async () => {
    // Arrange
    const wallet = new WalletTestApi().givenTheProfileOfEco1('user-1');

    // Act
    await wallet.whenTheUserAsksForTheirWallet('user-1');

    // Assert
    wallet.thenTheWalletIs({
      earned: 134,
      spent: 0,
      balance: 134,
      inventory: { [EconomyMother.linesBomb]: 1 },
      history: [],
    });
  });

  it('should_give_the_starting_gift_and_nothing_else_when_the_user_has_no_progress_nor_spends', async () => {
    // Arrange
    const wallet = new WalletTestApi();

    // Act
    await wallet.whenTheUserAsksForTheirWallet('user-1');

    // Assert
    wallet.thenTheWalletIs({ earned: 50, spent: 0, balance: 50, inventory: {}, history: [] });
  });

  it('should_ask_the_catalog_once_for_the_levels_the_user_completed', async () => {
    // Arrange
    const wallet = new WalletTestApi().givenTheProfileOfEco1('user-1');

    // Act
    await wallet.whenTheUserAsksForTheirWallet('user-1');

    // Assert
    wallet.thenTheLevelsAskedWere(
      EconomyMother.f1,
      EconomyMother.f2,
      EconomyMother.s1,
      EconomyMother.s2,
    );
  });

  it('should_count_only_the_level_part_of_a_completed_level_that_is_not_published', async () => {
    // Arrange: S1 is not published, so its 2 goals do not count (D-274)
    const wallet = new WalletTestApi().givenTheStoredProgressOf(
      'user-1',
      ProgressMother.sort({ [EconomyMother.s1]: {} }),
    );

    // Act
    await wallet.whenTheUserAsksForTheirWallet('user-1');

    // Assert
    wallet.thenTheHoneyIs({ earned: 60, spent: 0, balance: 60 });
  });

  describe('E-ECO-2 · balance, inventory and history (RN-ECO-21, 34)', () => {
    it('should_answer_the_wallet_of_the_contract_example_when_its_history_is_kept', async () => {
      // Arrange
      const example = WalletMother.eco2();
      const wallet = new WalletTestApi()
        .givenTheProfileOfEco1('user-1')
        .givenTheKeptSpendsOf('user-1', ...example.history);

      // Act
      await wallet.whenTheUserAsksForTheirWallet('user-1');

      // Assert
      wallet.thenTheWalletIs(example);
    });
  });

  describe('E-ECO-3 · a negative balance (RN-ECO-32)', () => {
    it('should_answer_a_balance_of_minus_15_when_both_phones_spent_offline', async () => {
      // Arrange
      const wallet = new WalletTestApi()
        .givenTheStoredProgressOf('user-1', ...EconomyMother.eco3Profile())
        .givenTheKeptSpendsOf(
          'user-1',
          SpendEntryMother.purchase(ShopMother.avatar, { jars: 40 }),
          SpendEntryMother.powerPaid(ShopMother.bomb, { jars: 35 }),
        );

      // Act
      await wallet.whenTheUserAsksForTheirWallet('user-1');

      // Assert
      wallet.thenTheHoneyIs({ earned: 60, spent: 75, balance: -15 });
    });
  });

  describe('SEC-API-01 · the user comes from the token', () => {
    it('should_read_only_the_progress_and_the_spends_of_the_user_it_was_given', async () => {
      // Arrange
      const wallet = new WalletTestApi()
        .givenTheProfileOfEco1('user-2')
        .givenTheKeptSpendsOf('user-2', SpendEntryMother.purchase(ShopMother.theme, { jars: 120 }));

      // Act
      await wallet.whenTheUserAsksForTheirWallet('user-1');

      // Assert
      wallet.thenOnlyTheDataOfTheUserWasRead('user-1');
      wallet.thenTheWalletIs({ earned: 50, spent: 0, balance: 50, inventory: {}, history: [] });
    });
  });
});
