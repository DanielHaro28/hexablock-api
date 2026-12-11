import { MalformedFileError } from './malformed-file.error.js';
import {
  SHOP_ITEM_KINDS,
  ShopCatalog,
  shopItem,
  type ShopItem,
  type ShopItemKind,
} from './shop.js';

type Json = Readonly<Record<string, unknown>>;

/** The languages every item names itself in (RN-TND-04). */
const LANGUAGES = ['es', 'en'] as const;

/** The units of a pack (RN-TND-04). */
const PACK_UNITS = { min: 2, max: 10 } as const;

/**
 * The catalog in the parsed JSON of `catalog.json` (RN-TND-02, 03), the same file the app reads
 * (`ShopCatalogMapper`), with the same shape: each item has its `id`, `kind`, `price`, `order` and `name`; a power
 * or a pack names its `power` (and a pack its `units`), a theme or an avatar its `look`, and a retired item says
 * `retired`. It also runs the checks of RN-TND-04 that the API can make when it loads the file: unique ids, prices
 * > 0, a pack of 2 to 10 units of a power the catalog sells alone, and names in `es` and `en`. Whether a theme or an
 * avatar names a look the app has is checked by the app. Pure: reading the file is the job of an adapter.
 * @throws MalformedFileError if the JSON does not have this shape or breaks a rule of RN-TND-04.
 */
export function parseShopCatalog(json: unknown): ShopCatalog {
  try {
    if (!isObject(json) || !Array.isArray(json['items'])) throw malformed('missing items');
    const items = json['items'].map(parseItem);
    const catalog = new ShopCatalog(items);
    for (const item of items) checkRules(item, catalog);
    return catalog;
  } catch (error) {
    if (error instanceof RangeError) throw malformed(error.message);
    throw error;
  }
}

function parseItem(json: unknown): ShopItem {
  if (!isObject(json)) throw malformed('malformed item');
  const { id, kind, price, order, name } = json;
  if (
    typeof id !== 'string' ||
    typeof kind !== 'string' ||
    !Number.isInteger(price) ||
    !Number.isInteger(order) ||
    !isObject(name)
  ) {
    throw malformed('malformed item');
  }
  if (!SHOP_ITEM_KINDS.includes(kind as ShopItemKind))
    throw malformed(`unknown item kind of ${id}`);
  const names: Record<string, string> = {};
  for (const [language, text] of Object.entries(name)) {
    if (typeof text !== 'string') throw malformed(`malformed name of ${id}`);
    names[language] = text;
  }
  return shopItem({
    id,
    kind: kind as ShopItemKind,
    price: price as number,
    order: order as number,
    name: names,
    power: optional(json, 'power', 'string'),
    units: optional(json, 'units', 'number') ?? 1,
    look: optional(json, 'look', 'string'),
    retired: optional(json, 'retired', 'boolean') ?? false,
  });
}

/** The checks of RN-TND-04 that need the whole catalog or go beyond what an item can be. */
function checkRules(item: ShopItem, catalog: ShopCatalog): void {
  for (const language of LANGUAGES) {
    if ((item.name[language] ?? '').trim() === '')
      throw malformed(`${item.id} has no name in ${language}`);
  }
  if (item.kind !== 'pack') return;
  if (item.units < PACK_UNITS.min || item.units > PACK_UNITS.max) {
    throw malformed(`pack ${item.id} must have ${PACK_UNITS.min} to ${PACK_UNITS.max} units`);
  }
  if (catalog.priceOfPower(item.power as string) === null) {
    throw malformed(`pack ${item.id} names a power the catalog does not sell`);
  }
}

function optional<T extends 'string' | 'number' | 'boolean'>(
  json: Json,
  key: string,
  type: T,
): (T extends 'string' ? string : T extends 'number' ? number : boolean) | null {
  const value = json[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== type || (type === 'number' && !Number.isInteger(value))) {
    throw malformed(`malformed ${key}`);
  }
  return value as T extends 'string' ? string : T extends 'number' ? number : boolean;
}

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function malformed(reason: string): MalformedFileError {
  return new MalformedFileError('catalog', reason);
}
