import type { Earnings } from './reward-policy.js';
import type { ShopCatalog } from './shop.js';

/** Why honey or inventory was spent (RN-ECO-20): an item bought in the shop or a power used in a game. */
export type SpendKind = 'purchase' | 'power';

export const SPEND_KINDS: readonly SpendKind[] = ['purchase', 'power'];

/**
 * One entry of the spend history (RN-ECO-20): entries are only added, never changed, and the server keeps them by
 * `id` (RN-ECO-30). The server keeps only entries that `validateSpends` accepted.
 */
export interface SpendEntry {
  /** A UUID made on the phone (RN-ECO-20). */
  readonly id: string;
  readonly kind: SpendKind;
  /** The id of the item bought or of the power used. */
  readonly item: string;
  /** The jars paid: 0 if a power was paid with the inventory. */
  readonly jars: number;
  /** The units it adds to the inventory of `item` (negative when a power uses one, RN-ECO-21). */
  readonly units: number;
  /** When it was made on the phone, ISO 8601 UTC. */
  readonly createdAt: string;
}

/**
 * The honey and the inventory of a profile (RN-ECO-21), a port of the app's `Wallet`: earned − the jars of the
 * entries, and the gifts of the achievements + the units of the entries.
 */
export class Wallet {
  private constructor(
    /** The honey earned (RN-ECO-10). */
    readonly earned: number,
    /** The jars spent (RN-ECO-21). */
    readonly spent: number,
    /** The units of each power, theme and avatar (RN-ECO-21); can be negative after two phones spent offline. */
    readonly inventory: ReadonlyMap<string, number>,
  ) {}

  /**
   * The wallet of a profile with `earnings` that spent `entries`. The entries are joined by id, so a repeated one
   * counts once (RN-ECO-32). `catalog` says what each item adds to: a pack adds to its power (RN-ECO-21).
   */
  static of({
    earnings,
    entries,
    catalog,
  }: {
    readonly earnings: Earnings;
    readonly entries: Iterable<SpendEntry>;
    readonly catalog: ShopCatalog;
  }): Wallet {
    const unique = new Map<string, SpendEntry>();
    for (const entry of entries) unique.set(entry.id, entry);
    const inventory = new Map(earnings.gifts);
    let spent = 0;
    for (const entry of unique.values()) {
      spent += entry.jars;
      const key = catalog.inventoryKeyOf(entry.item);
      inventory.set(key, (inventory.get(key) ?? 0) + entry.units);
    }
    return new Wallet(earnings.earned, spent, inventory);
  }

  /** The jars left: negative if two phones spent offline (RN-ECO-32). */
  get balance(): number {
    return this.earned - this.spent;
  }

  /** Whether `price` jars can be paid: the balance stays ≥ 0, so a negative balance pays nothing (RN-ECO-22, 32). */
  canPay(price: number): boolean {
    return price >= 0 && this.balance - price >= 0;
  }

  /** The units of `key` in the inventory; can be negative after two phones spent offline (RN-ECO-32). */
  units(key: string): number {
    return this.inventory.get(key) ?? 0;
  }

  /** Whether one unit of `key` can be used: at least one is left (RN-POD-11, RN-ECO-32). */
  canUse(key: string): boolean {
    return this.units(key) >= 1;
  }
}
