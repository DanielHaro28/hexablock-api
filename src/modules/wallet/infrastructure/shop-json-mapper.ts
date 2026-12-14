import { MalformedFileError } from '../domain/malformed-file.error.js';
import { SHOP_ITEM_KINDS, shopItem, type ShopItem, type ShopItemKind } from '../domain/shop.js';

type Json = Readonly<Record<string, unknown>>;

/**
 * Maps the parsed JSON of `catalog.json` (RN-TND-02, 03) into `ShopItem[]` (layer 3).
 * Catalog-wide invariants (RN-TND-04) are enforced by the domain (`validateShopCatalog`) via `LoadEconomyUseCase`.
 * @throws MalformedFileError if the JSON does not have the expected shape or an item breaks its invariants.
 */
export function mapShopItems(json: unknown): ShopItem[] {
  try {
    if (!isObject(json) || !Array.isArray(json['items'])) throw malformed('missing items');
    return json['items'].map(parseItem);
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
  if (!SHOP_ITEM_KINDS.includes(kind as ShopItemKind)) {
    throw malformed(`unknown item kind of ${id}`);
  }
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
