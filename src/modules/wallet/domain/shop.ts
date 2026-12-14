import { MalformedFileError } from './malformed-file.error.js';

/**
 * The shop catalog: what can be bought with honey (RN-TND-01 to 03). A port of the app's layer 2
 * (`hexa_application/lib/src/shop.dart`) over an identical copy of the same file (`prisma/seed/shop/catalog.json`).
 */

/**
 * The kinds of item (RN-TND-01): one use of a power (its price is what a power costs without inventory,
 * RN-POD-11), a pack of uses of a power, a theme and an avatar.
 */
export type ShopItemKind = 'power' | 'pack' | 'theme' | 'avatar';

export const SHOP_ITEM_KINDS: readonly ShopItemKind[] = ['power', 'pack', 'theme', 'avatar'];

/** One item of the catalog (RN-TND-02). */
export interface ShopItem {
  /** Readable, and never changes nor is reused (RN-TND-03). */
  readonly id: string;
  readonly kind: ShopItemKind;
  /** In jars; it never changes (RN-TND-03). */
  readonly price: number;
  /** Its place in the shop. */
  readonly order: number;
  /** Its name in each language (`es`, `en`). */
  readonly name: Readonly<Record<string, string>>;
  /** The power it gives uses of, for a power or a pack; null for a theme or an avatar. */
  readonly power: string | null;
  /** How many units it adds to the inventory. */
  readonly units: number;
  /** The set of tokens of a theme or the drawing of an avatar. */
  readonly look: string | null;
  /** No longer sold, but what was bought with it still counts (RN-TND-03). */
  readonly retired: boolean;
}

/** The kinds bought once and kept forever (RN-TND-12, 13). */
export function isCosmetic(kind: ShopItemKind): boolean {
  return kind === 'theme' || kind === 'avatar';
}

/**
 * An item. `units` is 1, `power` and `look` are null and `retired` is false unless given.
 * @throws RangeError if `id` is empty, `price` or `units` is not a positive integer, or a power or a pack has no
 * `power`, or a theme or an avatar has one.
 */
export function shopItem({
  id,
  kind,
  price,
  order,
  name,
  power = null,
  units = 1,
  look = null,
  retired = false,
}: Pick<ShopItem, 'id' | 'kind' | 'price' | 'order' | 'name'> &
  Partial<Pick<ShopItem, 'power' | 'units' | 'look' | 'retired'>>): ShopItem {
  if (id === '') throw new RangeError('id must not be empty');
  if (!Number.isInteger(price) || price < 1)
    throw new RangeError(`price of ${id} must be an integer ≥ 1`);
  if (!Number.isInteger(units) || units < 1)
    throw new RangeError(`units of ${id} must be an integer ≥ 1`);
  const needsPower = kind === 'power' || kind === 'pack';
  if (needsPower !== (power !== null)) {
    throw new RangeError(
      `power of ${id} ${needsPower ? 'is required' : 'must be null'} for a ${kind}`,
    );
  }
  return { id, kind, price, order, name: { ...name }, power, units, look, retired };
}

/** What an item adds to in the inventory: the power of a power or a pack, the item itself otherwise (RN-ECO-21). */
export function inventoryKey(item: ShopItem): string {
  return item.power ?? item.id;
}

/**
 * The items of the shop (RN-TND-02). It only rejects what cannot exist (a repeated id); the other checks of
 * RN-TND-04 belong to the reader of the file (`parseShopCatalog`).
 */
export class ShopCatalog {
  private readonly byIdMap: ReadonlyMap<string, ShopItem>;

  /** @throws RangeError if two items share an id (RN-TND-03). */
  constructor(items: Iterable<ShopItem>) {
    const list = [...items];
    this.byIdMap = new Map(list.map((item) => [item.id, item]));
    if (this.byIdMap.size !== list.length) throw new RangeError('the items repeat an id');
  }

  /** The items on sale, in their `order`: the retired ones are not (RN-TND-03). */
  get items(): readonly ShopItem[] {
    return [...this.byIdMap.values()]
      .filter((item) => !item.retired)
      .sort((a, b) => a.order - b.order);
  }

  /** The item `id`, also a retired one (what was bought with it still counts), or null if the catalog lacks it. */
  byId(id: string): ShopItem | null {
    return this.byIdMap.get(id) ?? null;
  }

  /** The price of one use of `power` without inventory, or null if no item on sale sells it alone (RN-POD-11). */
  priceOfPower(power: string): number | null {
    for (const item of this.byIdMap.values()) {
      if (item.kind === 'power' && item.power === power && !item.retired) return item.price;
    }
    return null;
  }

  /** Whether some item of the catalog, on sale or retired, gives uses of `power`. */
  knowsPower(power: string): boolean {
    return [...this.byIdMap.values()].some((item) => item.power === power);
  }

  /** What the item `id` adds to in the inventory; an item the catalog does not know adds to itself (RN-ECO-21). */
  inventoryKeyOf(id: string): string {
    const item = this.byIdMap.get(id);
    return item === undefined ? id : inventoryKey(item);
  }
}

/** The languages every item names itself in (RN-TND-04). */
const LANGUAGES = ['es', 'en'] as const;

/** The units of a pack (RN-TND-04). */
const PACK_UNITS = { min: 2, max: 10 } as const;

/**
 * Builds and validates a `ShopCatalog` against the domain invariants of RN-TND-04: unique ids, names in `es` and
 * `en`, packs of 2 to 10 units, and powers sold individually by the catalog.
 * @throws MalformedFileError if any invariant of RN-TND-04 is broken.
 */
export function validateShopCatalog(items: Iterable<ShopItem>): ShopCatalog {
  const list = [...items];
  try {
    const catalog = new ShopCatalog(list);
    for (const item of list) checkCatalogItemRules(item, catalog);
    return catalog;
  } catch (error) {
    if (error instanceof RangeError) throw new MalformedFileError('catalog', error.message);
    throw error;
  }
}

function checkCatalogItemRules(item: ShopItem, catalog: ShopCatalog): void {
  for (const language of LANGUAGES) {
    if ((item.name[language] ?? '').trim() === '') {
      throw new MalformedFileError('catalog', `${item.id} has no name in ${language}`);
    }
  }
  if (item.kind !== 'pack') return;
  if (item.units < PACK_UNITS.min || item.units > PACK_UNITS.max) {
    throw new MalformedFileError(
      'catalog',
      `pack ${item.id} must have ${PACK_UNITS.min} to ${PACK_UNITS.max} units`,
    );
  }
  if (catalog.priceOfPower(item.power as string) === null) {
    throw new MalformedFileError(
      'catalog',
      `pack ${item.id} names a power the catalog does not sell`,
    );
  }
}
