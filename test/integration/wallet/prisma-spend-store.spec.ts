import { afterAll, describe, it } from '@jest/globals';
import { SpendStoreTestApi } from '../../support/api/spend-store.test-api.js';
import { ShopMother } from '../../support/mothers/shop.mother.js';
import { SpendEntryMother } from '../../support/mothers/spend-entry.mother.js';

describe('ARQ-04-API §7 · PrismaSpendHistory and PrismaSpendTransactionRunner (PostgreSQL)', () => {
  afterAll(() => SpendStoreTestApi.close());

  const avatar = () => SpendEntryMother.purchase(ShopMother.avatar, { jars: 40 });
  const bomb = () => SpendEntryMother.powerFromInventory(ShopMother.bomb);

  it('should_read_back_the_kept_entries_as_they_were_sent_when_the_work_ends_well', async () => {
    // Arrange
    const entries = [avatar(), bomb()];
    const store = await SpendStoreTestApi.start();

    // Act
    await store.whenTheEntriesAreKept(entries);

    // Assert
    await store.thenTheHistoryIs(entries);
    await store.thenTheUnitOfWorkReads(entries);
  });

  it('should_read_back_an_empty_history_when_the_user_has_no_spends', async () => {
    // Arrange
    const store = await SpendStoreTestApi.start();

    // Act
    await store.whenTheEntriesAreKept([]);

    // Assert
    await store.thenTheHistoryIs([]);
  });

  it('should_order_the_history_by_date_and_then_by_id_when_entries_arrive_in_another_order', async () => {
    // Arrange
    const late = SpendEntryMother.madeAt(avatar(), '2026-12-10T16:00:00.000Z');
    const early = SpendEntryMother.madeAt(bomb(), '2026-12-10T14:00:00.000Z');
    const sameTimeB = SpendEntryMother.powerPaid(ShopMother.bomb, {
      jars: 35,
      id: '00000000-0000-4000-8000-0000000000bb',
    });
    const sameTimeA = SpendEntryMother.powerPaid(ShopMother.bomb, {
      jars: 35,
      id: '00000000-0000-4000-8000-0000000000aa',
    });
    const store = await SpendStoreTestApi.start();

    // Act
    await store.whenTheEntriesAreKept([late, sameTimeB, early, sameTimeA]);

    // Assert
    await store.thenTheHistoryIdsAre(early.id, sameTimeA.id, sameTimeB.id, late.id);
  });

  it('should_answer_the_date_in_UTC_with_milliseconds_when_the_phone_sent_it_without_them', async () => {
    // Arrange
    const entry = SpendEntryMother.madeAt(avatar(), '2026-12-10T16:01:00Z');
    const store = await SpendStoreTestApi.start();

    // Act
    await store.whenTheEntriesAreKept([entry]);

    // Assert
    await store.thenTheHistoryIs([{ ...entry, createdAt: '2026-12-10T16:01:00.000Z' }]);
  });

  describe('RN-ECO-30 · entries are kept by id', () => {
    it('should_keep_the_first_entry_and_not_change_it_when_its_id_is_added_again', async () => {
      // Arrange
      const first = avatar();
      const store = (await SpendStoreTestApi.start()).givenTheKeptEntries([first]);

      // Act
      await store.whenTheEntriesAreKept([{ ...first, jars: 999 }]);

      // Assert
      await store.thenTheHistoryIs([first]);
    });

    it('should_keep_the_same_id_for_two_users_and_read_each_one_only_its_own', async () => {
      // Arrange
      const anas = avatar();
      const luiss = { ...bomb(), id: anas.id };
      const store = (await SpendStoreTestApi.start())
        .givenThePlayer('Luis')
        .givenTheKeptEntries([anas]);

      // Act
      await store.whenTheEntriesAreKept([luiss], 'Luis');

      // Assert
      await store.thenTheHistoryIs([anas]);
      await store.thenTheHistoryIs([luiss], 'Luis');
    });
  });

  it('should_keep_nothing_when_the_work_fails_after_keeping', async () => {
    // Arrange
    const store = await SpendStoreTestApi.start();

    // Act
    await store.whenTheWorkFailsAfterKeeping([avatar()], 'the work failed');

    // Assert
    store.thenItFailedWith('the work failed');
    await store.thenTheNumberOfKeptEntriesIs(0);
  });

  it('should_keep_one_purchase_of_a_theme_when_a_second_batch_buys_it_while_the_first_holds_the_lock', async () => {
    // Arrange: the lock of the user makes the second batch wait and read what the first kept (RN-TND-12)
    const first = SpendEntryMother.purchase(ShopMother.theme, { jars: 120 });
    const store = await SpendStoreTestApi.start();

    // Act
    await store.whenASecondBatchBuysTheSameItemWhileTheFirstHasRead(
      first,
      SpendEntryMother.purchase(ShopMother.theme, { jars: 120 }),
    );

    // Assert
    await store.thenTheHistoryIs([first]);
  });

  it('should_remove_the_history_when_the_account_is_deleted', async () => {
    // Arrange
    const store = (await SpendStoreTestApi.start()).givenTheKeptEntries([avatar(), bomb()]);

    // Act
    await store.whenTheAccountIsDeleted();

    // Assert
    await store.thenTheNumberOfKeptEntriesIs(0);
  });

  it('should_throw_unauthorized_with_invalid_token_when_locking_a_missing_user_uuid', async () => {
    // Arrange
    const store = await SpendStoreTestApi.start();

    // Act
    await store.whenAnUnknownUserIsLocked('00000000-0000-4000-8000-000000000000');

    // Assert
    store.thenItFailedWithInvalidToken();
  });
});
