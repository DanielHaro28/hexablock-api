import { describe, it } from '@jest/globals';
import { ValidationError } from '../../../../src/common/domain/domain-error.js';
import { WalletTestApi } from '../../../support/api/wallet.test-api.js';
import { EconomyMother } from '../../../support/mothers/economy.mother.js';
import { ShopMother } from '../../../support/mothers/shop.mother.js';
import { SpendEntryMother } from '../../../support/mothers/spend-entry.mother.js';
import { WalletMother } from '../../../support/mothers/wallet.mother.js';

describe('RN-ECO-33 · RecordSpendsUseCase', () => {
  describe('E-TND-3 · a price that does not match the catalog (RN-TND-03)', () => {
    it('should_answer_the_results_and_the_wallet_of_the_contract_example', async () => {
      // Arrange
      const wallet = new WalletTestApi().givenTheProfileOfEco1('user-1');

      // Act
      await wallet.whenTheUserSends('user-1', ...WalletMother.tnd3Batch());

      // Assert
      wallet.thenTheAnswerIs(WalletMother.tnd3Result());
    });

    it('should_keep_only_the_accepted_entry_when_the_other_is_rejected', async () => {
      // Arrange
      const [wrongPrice, avatar] = WalletMother.tnd3Batch();
      const wallet = new WalletTestApi().givenTheProfileOfEco1('user-1');

      // Act
      await wallet.whenTheUserSends('user-1', wrongPrice!, avatar!);

      // Assert
      wallet.thenTheKeptSpendsOf('user-1', avatar!);
    });
  });

  describe('E-ECO-2 · the spends of the example are accepted (RN-ECO-21, RN-POD-11)', () => {
    it('should_accept_the_pack_and_the_two_bombs_and_answer_the_wallet_of_the_example', async () => {
      // Arrange
      const example = WalletMother.eco2();
      const wallet = new WalletTestApi().givenTheProfileOfEco1('user-1');

      // Act
      await wallet.whenTheUserSends('user-1', ...example.history);

      // Assert
      wallet.thenTheResultsAre(
        ...example.history.map((entry) => ({ id: entry.id, status: 'accepted' as const })),
      );
      wallet.thenTheWalletIs(example);
    });
  });

  describe('E-ECO-3 · two phones that spent offline (RN-ECO-32)', () => {
    const a1 = SpendEntryMother.purchase(ShopMother.avatar, { jars: 40 });
    const b1 = SpendEntryMother.powerPaid(ShopMother.bomb, { jars: 35 });

    it('should_keep_both_entries_and_answer_a_balance_of_minus_15_when_each_phone_sends_its_own', async () => {
      // Arrange
      const wallet = new WalletTestApi()
        .givenTheStoredProgressOf('user-1', ...EconomyMother.eco3Profile())
        .givenTheUserAlreadySent('user-1', a1);

      // Act
      await wallet.whenTheUserSends('user-1', b1);

      // Assert
      wallet.thenTheKeptSpendsOf('user-1', a1, b1);
      wallet.thenTheHoneyIs({ earned: 60, spent: 75, balance: -15 });
    });

    it('should_change_nothing_when_phone_a_sends_a1_again', async () => {
      // Arrange
      const wallet = new WalletTestApi()
        .givenTheStoredProgressOf('user-1', ...EconomyMother.eco3Profile())
        .givenTheKeptSpendsOf('user-1', b1)
        .givenTheUserAlreadySent('user-1', a1);

      // Act
      await wallet.whenTheUserSends('user-1', a1);

      // Assert
      wallet.thenTheBatchChangedNothing('user-1');
      wallet.thenNothingWasAdded();
    });
  });

  describe('RN-ECO-30 · a repeated batch', () => {
    it('should_answer_the_same_and_keep_nothing_new_when_the_same_batch_comes_again', async () => {
      // Arrange
      const wallet = new WalletTestApi()
        .givenTheProfileOfEco1('user-1')
        .givenTheUserAlreadySent('user-1', ...WalletMother.tnd3Batch());

      // Act
      await wallet.whenTheUserSends('user-1', ...WalletMother.tnd3Batch());

      // Assert
      wallet.thenTheBatchChangedNothing('user-1');
    });

    it('should_keep_an_entry_once_when_its_id_comes_twice_in_the_batch', async () => {
      // Arrange
      const pack = SpendEntryMother.purchase(ShopMother.eyePack, { jars: 40, units: 3 });
      const wallet = new WalletTestApi();

      // Act
      await wallet.whenTheUserSends('user-1', pack, pack);

      // Assert
      wallet.thenTheResultsAre(
        { id: pack.id, status: 'accepted' },
        { id: pack.id, status: 'accepted' },
      );
      wallet.thenTheKeptSpendsOf('user-1', pack);
    });
  });

  describe('E-TND-1 · a cosmetic is bought once (RN-TND-12)', () => {
    it('should_reject_the_theme_and_keep_nothing_when_an_earlier_batch_already_bought_it', async () => {
      // Arrange
      const first = SpendEntryMother.purchase(ShopMother.theme, { jars: 120 });
      const second = SpendEntryMother.purchase(ShopMother.theme, { jars: 120 });
      const wallet = new WalletTestApi().givenTheKeptSpendsOf('user-1', first);

      // Act
      await wallet.whenTheUserSends('user-1', second);

      // Assert
      wallet.thenTheResultsAre({
        id: second.id,
        status: 'rejected',
        reason: 'cosmetic-already-bought',
      });
      wallet.thenNothingWasAdded();
      wallet.thenTheHistoryIs(first);
    });
  });

  describe('SEC-API-06 · a body that breaks the contract', () => {
    it('should_reject_the_batch_with_the_errors_of_the_schema_and_start_no_transaction', async () => {
      // Arrange
      const tooLong = { pointer: '/entries', code: 'too-long' };
      const wallet = new WalletTestApi().givenTheBodyBreaksTheSchema(tooLong);

      // Act
      await wallet.whenTheUserSendsTheBody('user-1', { entries: [] });

      // Assert
      wallet.thenItIsRejectedWith(ValidationError);
      wallet.thenTheErrorsAre(tooLong);
      wallet.thenTheBatchNeverStarted();
    });
  });

  describe('SEC-API-01 · the user comes from the token', () => {
    it('should_lock_and_keep_only_for_the_user_it_was_given', async () => {
      // Arrange
      const avatar = SpendEntryMother.purchase(ShopMother.avatar, { jars: 40 });
      const wallet = new WalletTestApi();

      // Act
      await wallet.whenTheUserSends('user-1', avatar);

      // Assert
      wallet.thenTheLockedUsersWere('user-1');
      wallet.thenTheKeptSpendsOf('user-1', avatar);
      wallet.thenTheKeptSpendsOf('user-2');
    });
  });
});
