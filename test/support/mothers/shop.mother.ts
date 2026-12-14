import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type ShopCatalog, validateShopCatalog } from '../../../src/modules/wallet/domain/shop.js';
import { mapShopItems } from '../../../src/modules/wallet/infrastructure/shop-json-mapper.js';

/** The copy of the app's catalog (RN-TND-02), identical byte by byte to `app/assets/shop/catalog.json`. */
const CATALOG_FILE = resolve(import.meta.dirname, '../../../prisma/seed/shop/catalog.json');

/** One item as the catalog file writes it. */
export type ShopItemJson = Record<string, unknown>;

/**
 * The shop of the tests (D-231, ESTRATEGIA-PRUEBAS §5.1): the real catalog of `prisma/seed/shop/` and the ids and
 * prices of RN-TND-02 the examples use. Every call answers a fresh copy.
 */
export class ShopMother {
  /** 3 Sort hammers, for 75. */
  static readonly hammerPack = 'pack-sort-hammer-3';
  /** 3 Bee eyes, for 40. */
  static readonly eyePack = 'pack-fit-eye-3';
  /** One Sort hammer, for 30. */
  static readonly hammer = 'sort-hammer';
  /** One Bomb, for 35. */
  static readonly bomb = 'lines-bomb';
  /** One Bee eye, for 15. */
  static readonly eye = 'fit-eye';
  /** A theme, for 120. */
  static readonly theme = 'theme-lavanda';
  /** An avatar, for 40. */
  static readonly avatar = 'avatar-abi-taza';
  /** A theme that is no longer sold, for 100 (only in `withRetiredTheme`). */
  static readonly retiredTheme = 'theme-old';

  /** The real catalog, read from `prisma/seed/shop/catalog.json`. */
  static catalog(): ShopCatalog {
    return validateShopCatalog(mapShopItems(ShopMother.json()));
  }

  /** The real catalog and a retired theme, `theme-old`, for 100. */
  static withRetiredTheme(): ShopCatalog {
    return validateShopCatalog(
      mapShopItems(
        ShopMother.json(
          ShopMother.item({ id: ShopMother.retiredTheme, price: 100, look: 'old', retired: true }),
        ),
      ),
    );
  }

  /** The parsed JSON of the real file, with `extra` items at the end. */
  static json(...extra: readonly ShopItemJson[]): { items: ShopItemJson[] } {
    const file = JSON.parse(readFileSync(CATALOG_FILE, 'utf8')) as { items: ShopItemJson[] };
    return { items: [...file.items, ...extra] };
  }

  /** A valid theme as the file writes it, with the values `changes` names. */
  static item(changes: ShopItemJson = {}): ShopItemJson {
    return {
      id: 'theme-new',
      kind: 'theme',
      look: 'new',
      price: 100,
      order: 99,
      name: { es: 'Nuevo', en: 'New' },
      ...changes,
    };
  }
}
