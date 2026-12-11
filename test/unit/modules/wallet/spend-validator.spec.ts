import { describe, expect, it } from '@jest/globals';
import { validateSpends } from '../../../../src/modules/wallet/domain/spend-validator.js';
import { Wallet, type SpendEntry } from '../../../../src/modules/wallet/domain/wallet.js';
import { EconomyMother } from '../../../support/mothers/economy.mother.js';
import { ShopMother } from '../../../support/mothers/shop.mother.js';
import { SpendEntryMother } from '../../../support/mothers/spend-entry.mother.js';
import { WalletMother } from '../../../support/mothers/wallet.mother.js';

// The validation of a batch is a pure function of the catalog, the entries already kept and the batch (RN-ECO-33),
// so it is called directly with the real catalog of `prisma/seed/shop/` (ESTRATEGIA-PRUEBAS §5.1).

/** The outcome of the only entry of a batch sent to a server that kept `kept`. */
const outcomeOf = (
  entry: SpendEntry,
  kept: readonly SpendEntry[] = [],
  catalog = ShopMother.catalog(),
) => validateSpends(catalog, kept, [entry]).outcomes[0];

/** The wallet of a profile that earned `earned` jars and kept `entries`. */
const walletOf = (earned: number, entries: readonly SpendEntry[]) =>
  Wallet.of({ earnings: EconomyMother.earnings(earned), entries, catalog: ShopMother.catalog() });

describe('E-TND-1 · a cosmetic is bought once (RN-TND-12, 13)', () => {
  const first = SpendEntryMother.purchase(ShopMother.theme, { jars: 120 });
  const second = SpendEntryMother.purchase(ShopMother.theme, { jars: 120 });

  it('should_accept_the_first_purchase_of_a_theme_and_reject_the_second', () => {
    // Act
    const validation = validateSpends(ShopMother.catalog(), [], [first, second]);

    // Assert
    expect(validation.outcomes).toEqual([
      { id: first.id, status: 'accepted' },
      { id: second.id, status: 'rejected', reason: 'cosmetic-already-bought' },
    ]);
  });

  it('should_reject_the_theme_when_an_earlier_batch_already_bought_it', () => {
    // Act
    const outcome = outcomeOf(second, [first]);

    // Assert
    expect(outcome).toEqual({
      id: second.id,
      status: 'rejected',
      reason: 'cosmetic-already-bought',
    });
  });

  it('should_leave_180_jars_and_the_theme_in_the_inventory_when_only_the_first_is_kept', () => {
    // Arrange
    const kept = validateSpends(ShopMother.catalog(), [], [first, second]).toStore;

    // Act
    const wallet = walletOf(300, kept);

    // Assert
    expect([wallet.balance, wallet.units(ShopMother.theme)]).toEqual([180, 1]);
  });
});

describe('E-TND-2 · a pack can be bought again (RN-TND-12)', () => {
  const packs = () => [
    SpendEntryMother.purchase(ShopMother.eyePack, { jars: 40, units: 3 }),
    SpendEntryMother.purchase(ShopMother.eyePack, { jars: 40, units: 3 }),
  ];

  it('should_accept_two_purchases_of_the_same_pack', () => {
    // Arrange
    const entries = packs();

    // Act
    const validation = validateSpends(ShopMother.catalog(), [], entries);

    // Assert
    expect(validation.toStore).toEqual(entries);
  });

  it('should_leave_100_jars_and_6_bee_eyes_when_both_packs_are_kept', () => {
    // Act
    const wallet = walletOf(180, packs());

    // Assert
    expect([wallet.balance, wallet.units(ShopMother.eye)]).toEqual([100, 6]);
  });
});

describe('E-TND-3 · a price that does not match the catalog (RN-TND-03, RN-ECO-33)', () => {
  it('should_reject_that_entry_and_accept_the_others_of_the_batch', () => {
    // Arrange
    const wrongPrice = SpendEntryMother.purchase(ShopMother.hammerPack, { jars: 60, units: 3 });
    const avatar = SpendEntryMother.purchase(ShopMother.avatar, { jars: 40 });
    const bomb = SpendEntryMother.powerPaid(ShopMother.bomb, { jars: 35 });

    // Act
    const validation = validateSpends(ShopMother.catalog(), [], [wrongPrice, avatar, bomb]);

    // Assert
    expect(validation).toEqual({
      outcomes: [
        { id: wrongPrice.id, status: 'rejected', reason: 'price-mismatch' },
        { id: avatar.id, status: 'accepted' },
        { id: bomb.id, status: 'accepted' },
      ],
      toStore: [avatar, bomb],
    });
  });

  it('should_answer_the_results_of_the_contract_example_when_its_batch_is_validated', () => {
    // Arrange
    const batch = WalletMother.tnd3Batch();

    // Act
    const validation = validateSpends(ShopMother.catalog(), [], batch);

    // Assert
    expect(validation.outcomes).toEqual(WalletMother.tnd3Result().results);
  });

  it('should_give_the_wallet_of_the_contract_example_when_the_accepted_entry_is_kept', () => {
    // Arrange: the profile of E-ECO-1, 134 jars and the Bomb of its Lines record
    const kept = validateSpends(ShopMother.catalog(), [], WalletMother.tnd3Batch()).toStore;

    // Act
    const wallet = Wallet.of({
      earnings: EconomyMother.earnings(134, { [ShopMother.bomb]: 1 }),
      entries: kept,
      catalog: ShopMother.catalog(),
    });

    // Assert
    expect(WalletMother.json(wallet, kept)).toEqual(WalletMother.tnd3Result().wallet);
  });
});

describe('RN-ECO-33 · the reason of each rejected entry', () => {
  it.each<[string, SpendEntry, string]>([
    [
      'a purchase pays negative jars',
      SpendEntryMother.purchase(ShopMother.avatar, { jars: -40 }),
      'negative-jars',
    ],
    [
      'a power pays negative jars',
      SpendEntryMother.powerPaid(ShopMother.bomb, { jars: -35 }),
      'negative-jars',
    ],
    [
      'a purchase takes units',
      SpendEntryMother.purchase(ShopMother.hammerPack, { jars: 75, units: -3 }),
      'negative-units',
    ],
    [
      'the item is not in the catalog',
      SpendEntryMother.purchase('pack-gold-9', { jars: 10 }),
      'unknown-item',
    ],
    [
      'the pack is paid with other jars',
      SpendEntryMother.purchase(ShopMother.hammerPack, { jars: 60, units: 3 }),
      'price-mismatch',
    ],
    [
      'the theme is paid with nothing',
      SpendEntryMother.purchase(ShopMother.theme, { jars: 0 }),
      'price-mismatch',
    ],
    [
      'the pack adds other units',
      SpendEntryMother.purchase(ShopMother.hammerPack, { jars: 75, units: 5 }),
      'units-mismatch',
    ],
    [
      'the power is not in the catalog',
      SpendEntryMother.powerPaid('lines-laser', { jars: 35 }),
      'unknown-power',
    ],
    [
      'the power is paid with other jars',
      SpendEntryMother.powerPaid(ShopMother.bomb, { jars: 20 }),
      'price-mismatch',
    ],
    [
      'a paid power also takes a unit',
      SpendEntryMother.powerPaid(ShopMother.bomb, { jars: 35, units: -1 }),
      'units-mismatch',
    ],
    [
      'a power from the inventory takes two units',
      SpendEntryMother.powerFromInventory(ShopMother.bomb, { units: -2 }),
      'units-mismatch',
    ],
    [
      'a power from the inventory adds a unit',
      SpendEntryMother.powerFromInventory(ShopMother.bomb, { units: 1 }),
      'units-mismatch',
    ],
  ])('should_reject_the_entry_when_%s', (_case, entry, reason) => {
    // Act
    const outcome = outcomeOf(entry);

    // Assert
    expect(outcome).toEqual({ id: entry.id, status: 'rejected', reason });
  });

  it('should_reject_the_purchase_when_the_item_is_retired', () => {
    // Arrange
    const entry = SpendEntryMother.purchase(ShopMother.retiredTheme, { jars: 100 });

    // Act
    const outcome = outcomeOf(entry, [], ShopMother.withRetiredTheme());

    // Assert
    expect(outcome).toEqual({ id: entry.id, status: 'rejected', reason: 'item-retired' });
  });

  it.each<[string, SpendEntry]>([
    [
      'a single power is bought in the shop',
      SpendEntryMother.purchase(ShopMother.bomb, { jars: 35 }),
    ],
    ['a power is used from the inventory', SpendEntryMother.powerFromInventory(ShopMother.hammer)],
    ['a power is paid with its price', SpendEntryMother.powerPaid(ShopMother.hammer, { jars: 30 })],
    [
      'an avatar is bought for the first time',
      SpendEntryMother.purchase(ShopMother.avatar, { jars: 40 }),
    ],
  ])('should_accept_the_entry_when_%s', (_case, entry) => {
    // Act
    const outcome = outcomeOf(entry);

    // Assert
    expect(outcome).toEqual({ id: entry.id, status: 'accepted' });
  });

  it('should_not_reject_a_spend_when_the_balance_cannot_pay_it', () => {
    // Arrange: the server does not check the balance, two offline phones may leave it negative (RN-ECO-32)
    const theme = SpendEntryMother.purchase(ShopMother.theme, { jars: 120 });
    const noche = SpendEntryMother.purchase('theme-noche', { jars: 150 });

    // Act
    const validation = validateSpends(ShopMother.catalog(), [], [theme, noche]);

    // Assert
    expect(validation.toStore).toEqual([theme, noche]);
  });
});

describe('RN-ECO-30 · entries are kept by id', () => {
  it('should_store_an_entry_once_when_it_comes_twice_in_the_same_batch', () => {
    // Arrange
    const avatar = SpendEntryMother.purchase(ShopMother.avatar, { jars: 40 });

    // Act
    const validation = validateSpends(ShopMother.catalog(), [], [avatar, avatar]);

    // Assert
    expect(validation).toEqual({
      outcomes: [
        { id: avatar.id, status: 'accepted' },
        { id: avatar.id, status: 'accepted' },
      ],
      toStore: [avatar],
    });
  });

  it('should_give_the_same_reason_when_a_rejected_entry_comes_twice_in_the_same_batch', () => {
    // Arrange
    const wrong = SpendEntryMother.purchase(ShopMother.avatar, { jars: 1 });

    // Act
    const validation = validateSpends(ShopMother.catalog(), [], [wrong, wrong]);

    // Assert
    expect(validation.outcomes).toEqual([
      { id: wrong.id, status: 'rejected', reason: 'price-mismatch' },
      { id: wrong.id, status: 'rejected', reason: 'price-mismatch' },
    ]);
  });

  it('should_accept_and_store_nothing_when_a_kept_id_comes_with_other_values', () => {
    // Arrange: the kept entry counts; the id names the entry (RN-ECO-32)
    const kept = SpendEntryMother.purchase(ShopMother.avatar, { jars: 40, id: 'same' });
    const changed = SpendEntryMother.purchase(ShopMother.theme, { jars: 120, id: 'same' });

    // Act
    const validation = validateSpends(ShopMother.catalog(), [kept], [changed]);

    // Assert
    expect(validation).toEqual({ outcomes: [{ id: 'same', status: 'accepted' }], toStore: [] });
  });
});
