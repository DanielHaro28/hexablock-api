import { describe, expect, it } from '@jest/globals';
import { validateSpends } from '../../../../src/modules/wallet/domain/spend-validator.js';
import { Wallet, type SpendEntry } from '../../../../src/modules/wallet/domain/wallet.js';
import { EconomyMother } from '../../../support/mothers/economy.mother.js';
import { ShopMother } from '../../../support/mothers/shop.mother.js';
import { SpendEntryMother } from '../../../support/mothers/spend-entry.mother.js';
import { WalletMother } from '../../../support/mothers/wallet.mother.js';

// The wallet is a pure function of the earnings, the spend history and the catalog (RN-ECO-21), so it is built
// directly with the real catalog of `prisma/seed/shop/` (ESTRATEGIA-PRUEBAS §5.1), as the app's `wallet_test.dart`.

/** The wallet of a profile that earned `earned` jars and the `gifts` of its achievements and spent `entries`. */
const walletOf = (
  earned: number,
  entries: readonly SpendEntry[],
  gifts: Readonly<Record<string, number>> = {},
) =>
  Wallet.of({
    earnings: EconomyMother.earnings(earned, gifts),
    entries,
    catalog: ShopMother.catalog(),
  });

describe('E-ECO-2 · balance, inventory and a rejected spend (RN-ECO-21, 22, RN-POD-11)', () => {
  // The profile of E-ECO-1: 134 jars and the Bomb of its Lines record.
  const gifts = { [ShopMother.bomb]: 1 };
  const spends = () => [
    SpendEntryMother.purchase(ShopMother.hammerPack, { jars: 75, units: 3 }),
    SpendEntryMother.powerFromInventory(ShopMother.bomb),
    SpendEntryMother.powerPaid(ShopMother.bomb, { jars: 35 }),
  ];

  it('should_accept_the_pack_and_the_two_bombs_when_the_server_validates_them', () => {
    // Arrange
    const entries = spends();

    // Act
    const validation = validateSpends(ShopMother.catalog(), [], entries);

    // Assert
    expect(validation.toStore).toEqual(entries);
  });

  it('should_leave_24_jars_3_hammers_and_no_bomb_when_a_pack_and_two_bombs_are_spent', () => {
    // Act
    const wallet = walletOf(134, spends(), gifts);

    // Assert
    expect([
      wallet.balance,
      wallet.units(ShopMother.hammer),
      wallet.units(ShopMother.bomb),
    ]).toEqual([24, 3, 0]);
  });

  it('should_not_pay_a_theme_of_120_when_24_jars_are_left', () => {
    // Arrange
    const wallet = walletOf(134, spends(), gifts);

    // Act
    const canPay = wallet.canPay(120);

    // Assert
    expect(canPay).toBe(false);
  });

  it('should_keep_24_jars_and_leave_2_hammers_when_one_is_used_from_the_inventory', () => {
    // Arrange
    const entries = [...spends(), SpendEntryMother.powerFromInventory(ShopMother.hammer)];

    // Act
    const wallet = walletOf(134, entries, gifts);

    // Assert
    expect([wallet.balance, wallet.units(ShopMother.hammer)]).toEqual([24, 2]);
  });

  it('should_give_the_wallet_of_the_contract_example_when_its_history_is_kept', () => {
    // Arrange
    const example = WalletMother.eco2();

    // Act
    const wallet = walletOf(134, example.history, gifts);

    // Assert
    expect(WalletMother.json(wallet, example.history)).toEqual(example);
  });
});

describe('E-ECO-3 · two offline phones merge spends by id (RN-ECO-32)', () => {
  const a1 = SpendEntryMother.purchase(ShopMother.avatar, { jars: 40, id: 'a1' });
  const b1 = SpendEntryMother.powerPaid(ShopMother.bomb, { jars: 35, id: 'b1' });

  it('should_keep_both_entries_when_each_phone_sends_its_own', () => {
    // Arrange
    const kept = validateSpends(ShopMother.catalog(), [], [a1]).toStore;

    // Act
    const validation = validateSpends(ShopMother.catalog(), kept, [b1]);

    // Assert
    expect([...kept, ...validation.toStore]).toEqual([a1, b1]);
  });

  it('should_leave_the_balance_at_minus_15_when_both_entries_are_joined', () => {
    // Act
    const wallet = walletOf(60, [a1, b1]);

    // Assert
    expect([wallet.balance, wallet.units(ShopMother.avatar)]).toEqual([-15, 1]);
  });

  it('should_pay_nothing_when_the_balance_is_negative', () => {
    // Arrange
    const wallet = walletOf(60, [a1, b1]);

    // Act
    const canPay = wallet.canPay(0);

    // Assert
    expect(canPay).toBe(false);
  });

  it('should_accept_a1_again_and_store_nothing_when_phone_a_sends_it_twice', () => {
    // Act
    const validation = validateSpends(ShopMother.catalog(), [a1, b1], [a1]);

    // Assert
    expect(validation).toEqual({ outcomes: [{ id: 'a1', status: 'accepted' }], toStore: [] });
  });

  it('should_not_change_the_balance_when_a1_arrives_twice', () => {
    // Act
    const wallet = walletOf(60, [a1, b1, a1]);

    // Assert
    expect(wallet.balance).toBe(-15);
  });
});

describe('RN-ECO-21 · balance and inventory', () => {
  it('should_add_the_gifts_to_the_inventory_when_there_are_no_entries', () => {
    // Act
    const wallet = walletOf(60, [], { [ShopMother.hammer]: 1 });

    // Assert
    expect(wallet.inventory).toEqual(new Map([[ShopMother.hammer, 1]]));
  });

  it('should_keep_a_bought_theme_in_the_inventory_when_it_is_paid', () => {
    // Arrange
    const entries = [SpendEntryMother.purchase(ShopMother.theme, { jars: 120 })];

    // Act
    const wallet = walletOf(200, entries);

    // Assert
    expect([wallet.spent, wallet.units(ShopMother.theme)]).toEqual([120, 1]);
  });

  it('should_count_an_item_the_catalog_does_not_know_as_itself', () => {
    // Arrange
    const entries = [SpendEntryMother.purchase('avatar-new', { jars: 10 })];

    // Act
    const wallet = walletOf(50, entries);

    // Assert
    expect(wallet.units('avatar-new')).toBe(1);
  });
});

describe('RN-ECO-22 · paying with honey', () => {
  it('should_pay_when_the_price_leaves_the_balance_at_zero', () => {
    // Act
    const canPay = walletOf(40, []).canPay(40);

    // Assert
    expect(canPay).toBe(true);
  });

  it('should_not_pay_a_negative_price', () => {
    // Act
    const canPay = walletOf(40, []).canPay(-1);

    // Assert
    expect(canPay).toBe(false);
  });
});

describe('RN-ECO-32 · a negative inventory', () => {
  it('should_not_use_a_power_when_its_inventory_is_negative', () => {
    // Arrange
    const entries = [
      SpendEntryMother.powerFromInventory(ShopMother.hammer),
      SpendEntryMother.powerFromInventory(ShopMother.hammer),
    ];
    const wallet = walletOf(50, entries, { [ShopMother.hammer]: 1 });

    // Act
    const canUse = wallet.canUse(ShopMother.hammer);

    // Assert
    expect([wallet.units(ShopMother.hammer), canUse]).toEqual([-1, false]);
  });

  it('should_use_a_power_when_one_unit_is_left', () => {
    // Act
    const canUse = walletOf(50, [], { [ShopMother.hammer]: 1 }).canUse(ShopMother.hammer);

    // Assert
    expect(canUse).toBe(true);
  });
});
