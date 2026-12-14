import { afterAll, beforeAll, beforeEach, describe, it } from '@jest/globals';
import { WalletHttpTestApi } from '../support/api/wallet-http.test-api.js';
import { EconomyMother } from '../support/mothers/economy.mother.js';
import { ShopMother } from '../support/mothers/shop.mother.js';
import { SpendEntryMother } from '../support/mothers/spend-entry.mother.js';
import { UserMother } from '../support/mothers/user.mother.js';
import { WalletMother } from '../support/mothers/wallet.mother.js';

const ANA = UserMother.account();
const LUIS = UserMother.otherAccount();

describe('RF-111 · GET /v1/me/wallet and POST /v1/me/wallet/spends (PostgreSQL)', () => {
  let api: WalletHttpTestApi;

  beforeAll(async () => {
    api = await WalletHttpTestApi.start();
  });

  afterAll(async () => {
    await api.close();
  });

  beforeEach(async () => {
    await api.reset();
    await api.givenThePublishedLevels(...EconomyMother.eco1Levels());
    await api.givenTheUsers(ANA, LUIS);
    // Ana has the profile of E-ECO-1: 134 jars and the Bomb of her Lines record
    await api.givenTheStoredProgressOf(ANA, ...EconomyMother.eco1Profile());
  });

  describe('E-ECO-2 · balance, inventory and history (RN-ECO-21, 31, 34)', () => {
    it('should_answer_the_wallet_of_the_contract_example_when_its_spends_were_sent', async () => {
      // Arrange
      const example = WalletMother.eco2();
      await api.givenTheUserSpent(ANA, ...example.history);

      // Act
      await api.whenTheWalletIsReadBy(ANA);

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheWalletIs(example);
    });

    it('should_answer_the_honey_of_the_progress_and_no_history_when_nothing_was_spent', async () => {
      // Act
      await api.whenTheWalletIsReadBy(ANA);

      // Assert
      api.thenTheWalletIs({
        earned: 134,
        spent: 0,
        balance: 134,
        inventory: { [EconomyMother.linesBomb]: 1 },
        history: [],
      });
    });
  });

  describe('E-TND-3 · a batch with a price that does not match the catalog (RN-ECO-33, RN-TND-03)', () => {
    it('should_answer_the_result_of_the_contract_example_when_its_batch_is_sent', async () => {
      // Act
      await api.whenTheUserSends(ANA, ...WalletMother.tnd3Batch());

      // Assert
      api.thenTheAnswerIs(200);
      api.thenTheResultIs(WalletMother.tnd3Result());
    });

    it('should_keep_only_the_accepted_entry_when_the_batch_is_sent', async () => {
      // Arrange
      const [, avatar] = WalletMother.tnd3Batch();

      // Act
      await api.whenTheUserSends(ANA, ...WalletMother.tnd3Batch());

      // Assert
      await api.thenTheKeptSpendsOf(ANA, avatar!.id);
    });
  });

  describe('RN-ECO-30 · a repeated batch changes nothing', () => {
    it('should_answer_the_same_and_keep_each_entry_once_when_the_same_batch_is_sent_twice', async () => {
      // Arrange
      const [, avatar] = WalletMother.tnd3Batch();

      // Act
      await api.whenTheUserSendsTwice(ANA, ...WalletMother.tnd3Batch());

      // Assert
      api.thenBothAnswersAreTheSame();
      await api.thenTheKeptSpendsOf(ANA, avatar!.id);
    });
  });

  describe('RN-TND-12 · a cosmetic is bought once, also by batches at the same time', () => {
    it('should_accept_one_purchase_of_the_theme_and_reject_the_others_when_three_batches_buy_it_at_once', async () => {
      // Arrange
      const themes = [1, 2, 3].map(() =>
        SpendEntryMother.purchase(ShopMother.theme, { jars: 120 }),
      );

      // Act
      await api.whenTheUserSendsAtOnce(ANA, ...themes);

      // Assert
      api.thenTheOutcomesOfTheBatchesAre(
        'accepted',
        'rejected:cosmetic-already-bought',
        'rejected:cosmetic-already-bought',
      );
    });
  });

  describe('SEC-API-01 · the user comes from the token', () => {
    it('should_never_show_the_spends_of_another_user_when_the_wallet_is_read', async () => {
      // Arrange
      await api.givenTheUserSpent(ANA, SpendEntryMother.purchase(ShopMother.theme, { jars: 120 }));

      // Act
      await api.whenTheWalletIsReadBy(LUIS);

      // Assert
      api.thenTheWalletIs({ earned: 50, spent: 0, balance: 50, inventory: {}, history: [] });
    });

    it('should_keep_the_spends_for_the_user_of_the_token_when_a_batch_is_sent', async () => {
      // Arrange
      const avatar = SpendEntryMother.purchase(ShopMother.avatar, { jars: 40 });

      // Act
      await api.whenTheUserSends(LUIS, avatar);

      // Assert
      await api.thenTheKeptSpendsOf(LUIS, avatar.id);
      await api.thenTheKeptSpendsOf(ANA);
    });
  });

  describe('SEC-API-02 · both routes need a token', () => {
    it('should_answer_401_when_the_wallet_is_read_without_a_token', async () => {
      // Act
      await api.whenTheWalletIsReadWithoutAToken();

      // Assert
      api.thenTheAnswerIs(401);
      api.thenItAsksForABearerToken();
    });

    it('should_answer_401_and_keep_nothing_when_spends_are_sent_without_a_token', async () => {
      // Act
      await api.whenSpendsAreSentWithoutAToken(...WalletMother.tnd3Batch());

      // Assert
      api.thenTheAnswerIs(401);
      api.thenItAsksForABearerToken();
      await api.thenNoSpendIsStored();
    });
  });

  describe('SEC-API-06 · a body that breaks the contract is rejected as a whole', () => {
    it('should_answer_400_and_keep_nothing_when_an_entry_has_an_unknown_kind', async () => {
      // Arrange
      const [wrongPrice, avatar] = WalletMother.tnd3Batch();

      // Act
      await api.whenTheUserSendsTheBody(ANA, {
        entries: [{ ...wrongPrice, kind: 'gift' }, avatar],
      });

      // Assert
      api.thenTheAnswerIs(400);
      api.thenTheProblemCodeIs('validation-failed');
      api.thenTheProblemHasTheError({ pointer: '/entries/0/kind', code: 'invalid-value' });
      await api.thenNoSpendIsStored();
    });

    it('should_answer_400_with_too_long_when_the_batch_has_more_than_100_entries', async () => {
      // Arrange
      const entries = Array.from({ length: 101 }, () =>
        SpendEntryMother.powerFromInventory(ShopMother.bomb),
      );

      // Act
      await api.whenTheUserSends(ANA, ...entries);

      // Assert
      api.thenTheAnswerIs(400);
      api.thenTheProblemHasTheError({ pointer: '/entries', code: 'too-long' });
      await api.thenNoSpendIsStored();
    });
  });

  describe('ECO-03 · the user of a valid token no longer exists', () => {
    it('should_answer_401_with_invalid_token_and_store_nothing_when_a_deleted_user_sends_a_valid_spend', async () => {
      // Arrange: Ana's token is still valid, but her account was deleted
      await api.givenTheUserWasDeleted(ANA);
      const avatar = SpendEntryMother.purchase(ShopMother.avatar, { jars: 40 });

      // Act
      await api.whenTheUserSends(ANA, avatar);

      // Assert
      api.thenTheAnswerIs(401);
      api.thenTheProblemCodeIs('unauthorized');
      api.thenItSaysTheTokenIsInvalid();
      await api.thenNoSpendIsStored();
    });

    it('should_answer_401_with_invalid_token_and_store_nothing_when_a_deleted_user_sends_a_rejected_batch', async () => {
      // Arrange: a batch whose entries are all rejected by domain rules (wrong price)
      await api.givenTheUserWasDeleted(ANA);
      const [wrongPrice] = WalletMother.tnd3Batch();

      // Act
      await api.whenTheUserSends(ANA, wrongPrice!);

      // Assert
      api.thenTheAnswerIs(401);
      api.thenTheProblemCodeIs('unauthorized');
      api.thenItSaysTheTokenIsInvalid();
      await api.thenNoSpendIsStored();
    });
  });
});
