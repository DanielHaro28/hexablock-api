import { afterAll, beforeAll, beforeEach, describe, it } from '@jest/globals';
import { WalletHttpTestApi } from '../support/api/wallet-http.test-api.js';
import { EconomyMother } from '../support/mothers/economy.mother.js';
import { LevelMother } from '../support/mothers/level.mother.js';
import { ProgressMother } from '../support/mothers/progress.mother.js';
import { SpendEntryMother } from '../support/mothers/spend-entry.mother.js';
import { UserMother } from '../support/mothers/user.mother.js';

const ANA = UserMother.account();
const LUIS = UserMother.otherAccount();

const SORT_ANY_005_V1 = LevelMother.sortOfAnyTopology({
  id: 'sort-any-005',
  order: 5,
  version: 1,
  variant: { ...LevelMother.sortVariant(), goals: 5 },
});

const SORT_ANY_005_V2_GOALS_2 = LevelMother.sortOfAnyTopology({
  id: 'sort-any-005',
  order: 5,
  version: 2,
  variant: { ...LevelMother.sortVariant(), goals: 2 },
});

const SORT_ANY_005_V2_ORDER_6 = LevelMother.sortOfAnyTopology({
  id: 'sort-any-005',
  order: 6,
  version: 2,
  variant: { ...LevelMother.sortVariant(), goals: 5 },
});

describe('RN-COM-74, RN-ECO-12, RN-ECO-14 · catalog updates preserve earned rewards (D-274)', () => {
  let api: WalletHttpTestApi;

  beforeAll(async () => {
    api = await WalletHttpTestApi.start();
  });

  afterAll(async () => {
    await api.close();
  });

  beforeEach(async () => {
    await api.reset();
    await api.givenThePublishedLevels(SORT_ANY_005_V1);
    await api.givenAnAdministrator();
    await api.givenTheUsers(ANA, LUIS);
  });

  it('should_preserve_earned_honey_for_existing_player_and_apply_new_goals_to_new_player_when_admin_updates_goals', async () => {
    // Arrange
    await api.givenTheUserSyncedProgress(ANA, ProgressMother.sort({ 'sort-any-005': {} }, 'any'));

    // Act
    await api.whenAdminUpdatesLevel(SORT_ANY_005_V2_GOALS_2);
    await api.whenTheWalletIsReadBy(ANA);

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheWalletHas({ earned: 65, inventory: { [EconomyMother.sortHammer]: 1 } });

    await api.givenTheUserSyncedProgress(LUIS, ProgressMother.sort({ 'sort-any-005': {} }, 'any'));
    await api.whenTheWalletIsReadBy(LUIS);
    api.thenTheAnswerIs(200);
    api.thenTheWalletHas({ earned: 62, inventory: { [EconomyMother.sortHammer]: 1 } });
  });

  it('should_keep_spent_gift_at_zero_for_existing_player_and_omit_gift_for_new_player_when_admin_updates_order', async () => {
    // Arrange
    await api.givenTheUserSyncedProgress(ANA, ProgressMother.sort({ 'sort-any-005': {} }, 'any'));
    await api.givenTheUserSpent(ANA, SpendEntryMother.powerFromInventory(EconomyMother.sortHammer));

    // Act
    await api.whenAdminUpdatesLevel(SORT_ANY_005_V2_ORDER_6);
    await api.whenTheWalletIsReadBy(ANA);

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheWalletHas({ earned: 65, inventory: { [EconomyMother.sortHammer]: 0 } });

    await api.givenTheUserSyncedProgress(LUIS, ProgressMother.sort({ 'sort-any-005': {} }, 'any'));
    await api.whenTheWalletIsReadBy(LUIS);
    api.thenTheAnswerIs(200);
    api.thenTheWalletHas({ earned: 65, inventory: {} });
  });

  it('should_preserve_earned_honey_for_existing_player_and_apply_new_goals_to_new_player_when_bundled_seed_updates_goals', async () => {
    // Arrange
    await api.givenTheUserSyncedProgress(ANA, ProgressMother.sort({ 'sort-any-005': {} }, 'any'));

    // Act
    await api.whenBundledLevelsUpdate([SORT_ANY_005_V2_GOALS_2]);
    await api.whenTheWalletIsReadBy(ANA);

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheWalletHas({ earned: 65, inventory: { [EconomyMother.sortHammer]: 1 } });

    await api.givenTheUserSyncedProgress(LUIS, ProgressMother.sort({ 'sort-any-005': {} }, 'any'));
    await api.whenTheWalletIsReadBy(LUIS);
    api.thenTheAnswerIs(200);
    api.thenTheWalletHas({ earned: 62, inventory: { [EconomyMother.sortHammer]: 1 } });
  });

  it('should_keep_spent_gift_at_zero_for_existing_player_and_omit_gift_for_new_player_when_bundled_seed_updates_order', async () => {
    // Arrange
    await api.givenTheUserSyncedProgress(ANA, ProgressMother.sort({ 'sort-any-005': {} }, 'any'));
    await api.givenTheUserSpent(ANA, SpendEntryMother.powerFromInventory(EconomyMother.sortHammer));

    // Act
    await api.whenBundledLevelsUpdate([SORT_ANY_005_V2_ORDER_6]);
    await api.whenTheWalletIsReadBy(ANA);

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheWalletHas({ earned: 65, inventory: { [EconomyMother.sortHammer]: 0 } });

    await api.givenTheUserSyncedProgress(LUIS, ProgressMother.sort({ 'sort-any-005': {} }, 'any'));
    await api.whenTheWalletIsReadBy(LUIS);
    api.thenTheAnswerIs(200);
    api.thenTheWalletHas({ earned: 65, inventory: {} });
  });
});
