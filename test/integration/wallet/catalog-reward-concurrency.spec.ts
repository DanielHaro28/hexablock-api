import { afterAll, describe, it } from '@jest/globals';
import { RewardConcurrencyTestApi } from '../../support/api/reward-concurrency.test-api.js';
import { EconomyMother } from '../../support/mothers/economy.mother.js';
import { LevelMother } from '../../support/mothers/level.mother.js';
import { ProgressMother } from '../../support/mothers/progress.mother.js';
import { SpendEntryMother } from '../../support/mothers/spend-entry.mother.js';

const SORT_ANY_005_V1 = LevelMother.sortOfAnyTopology({
  id: 'sort-any-005',
  order: 5,
  version: 1,
  variant: { ...LevelMother.sortVariant(), goals: 5 },
});

const SORT_ANY_005_V2 = LevelMother.sortOfAnyTopology({
  id: 'sort-any-005',
  order: 6,
  version: 2,
  variant: { ...LevelMother.sortVariant(), goals: 2 },
});

afterAll(() => RewardConcurrencyTestApi.close());

describe('RN-COM-74, RN-ECO-12, RN-ECO-14 · concurrent catalog updates and wallet reads (PostgreSQL)', () => {
  it('should_serialize_catalog_update_behind_in_flight_sync_and_preserve_rewards_including_consumed_hammer', async () => {
    // Arrange
    const test = (await RewardConcurrencyTestApi.start())
      .givenTheUser()
      .givenThePublishedLevel(SORT_ANY_005_V1);

    // Act
    await test.whenSyncAndCatalogUpdateRaceWithConsumedHammer(
      ProgressMother.sort({ 'sort-any-005': {} }),
      LevelMother.validated(SORT_ANY_005_V2, 2),
      SpendEntryMother.powerFromInventory(EconomyMother.sortHammer),
    );

    // Assert
    test.thenTheCatalogUpdateBlockedUntilSyncCommitted();
    test.thenTheWalletBeforeSpendHad({ earned: 65, inventory: { [EconomyMother.sortHammer]: 1 } });
    test.thenTheWalletAfterSpendHas({ earned: 65, inventory: { [EconomyMother.sortHammer]: 0 } });
    await test.thenTheEntitlementWasPreserved('hexa-sort', 'hex', 'sort-any-005', {
      orders: [5],
      variant: { goals: 5 },
    });
  });

  it('should_not_mix_pre_update_entitlements_with_post_update_level_when_catalog_updates_mid_wallet_read', async () => {
    // Arrange
    const test = (await RewardConcurrencyTestApi.start())
      .givenTheUser()
      .givenThePublishedLevel(SORT_ANY_005_V1)
      .givenTheStoredProgress(ProgressMother.sort({ 'sort-any-005': {} }));

    // Act
    await test.whenCatalogUpdatesBetweenEntitlementsAndLevelsReads(
      LevelMother.validated(SORT_ANY_005_V2, 2),
    );

    // Assert
    test.thenBothReadsSawConsistentRewards({
      earned: 65,
      inventory: { [EconomyMother.sortHammer]: 1 },
    });
  });
});
