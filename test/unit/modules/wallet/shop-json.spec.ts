import { describe, expect, it } from '@jest/globals';
import { MalformedFileError } from '../../../../src/modules/wallet/domain/malformed-file.error.js';
import {
  ShopCatalog,
  shopItem,
  validateShopCatalog,
} from '../../../../src/modules/wallet/domain/shop.js';
import { mapShopItems } from '../../../../src/modules/wallet/infrastructure/shop-json-mapper.js';
import { ShopMother } from '../../../support/mothers/shop.mother.js';

// The catalog and its reader are pure, so they are tested directly with the real file of `prisma/seed/shop/`
// (ESTRATEGIA-PRUEBAS §5.1), the same one the app reads.

describe('RN-TND-02 · the catalog file of the build', () => {
  it('should_sell_the_29_items_in_their_order_when_the_real_file_is_parsed', () => {
    // Act
    const items = ShopMother.catalog().items;

    // Assert
    expect([items.length, items[0]?.id, items.at(-1)?.id]).toEqual([
      29,
      ShopMother.hammerPack,
      'avatar-mariposa',
    ]);
  });

  it('should_read_a_pack_with_its_power_units_and_price', () => {
    // Act
    const pack = ShopMother.catalog().byId(ShopMother.hammerPack);

    // Assert
    expect(pack).toMatchObject({
      kind: 'pack',
      power: ShopMother.hammer,
      units: 3,
      price: 75,
      retired: false,
    });
  });

  it('should_read_a_theme_as_one_unit_of_itself', () => {
    // Act
    const theme = ShopMother.catalog().byId(ShopMother.theme);

    // Assert
    expect(theme).toMatchObject({ kind: 'theme', power: null, units: 1, look: 'lavanda' });
  });
});

describe('RN-TND-03 · ids, prices and retired items', () => {
  it('should_not_sell_a_retired_item_but_still_know_it', () => {
    // Arrange
    const catalog = ShopMother.withRetiredTheme();

    // Act
    const onSale = catalog.items.map((item) => item.id);

    // Assert
    expect([
      onSale.includes(ShopMother.retiredTheme),
      catalog.byId(ShopMother.retiredTheme)?.price,
    ]).toEqual([false, 100]);
  });

  it('should_give_the_price_of_one_use_of_a_power_when_the_catalog_sells_it_alone', () => {
    // Act
    const price = ShopMother.catalog().priceOfPower(ShopMother.bomb);

    // Assert
    expect(price).toBe(35);
  });

  it('should_give_no_price_when_no_item_on_sale_sells_the_power_alone', () => {
    // Act
    const price = ShopMother.catalog().priceOfPower('lines-laser');

    // Assert
    expect(price).toBeNull();
  });

  it('should_add_a_pack_to_its_power_and_an_unknown_item_to_itself', () => {
    // Arrange
    const catalog = ShopMother.catalog();

    // Act
    const keys = [catalog.inventoryKeyOf(ShopMother.eyePack), catalog.inventoryKeyOf('avatar-new')];

    // Assert
    expect(keys).toEqual([ShopMother.eye, 'avatar-new']);
  });

  it('should_fail_when_two_items_share_an_id', () => {
    // Arrange
    const theme = shopItem({
      id: 'theme-a',
      kind: 'theme',
      price: 10,
      order: 1,
      name: { es: 'A', en: 'A' },
    });

    // Act
    const build = () => new ShopCatalog([theme, theme]);

    // Assert
    expect(build).toThrow(RangeError);
  });
});

describe('RN-TND-04 · the checks of the catalog when the API loads it', () => {
  it.each<[string, unknown]>([
    ['the file has no items', {}],
    [
      'an item is not an object',
      ShopMother.json('theme-new' as unknown as Record<string, unknown>),
    ],
    ['an item has no price', ShopMother.json(ShopMother.item({ price: undefined }))],
    ['an item has an unknown kind', ShopMother.json(ShopMother.item({ kind: 'sticker' }))],
    ['a name is not a text', ShopMother.json(ShopMother.item({ name: { es: 'Nuevo', en: 7 } }))],
    ['an item has no name in English', ShopMother.json(ShopMother.item({ name: { es: 'Nuevo' } }))],
    [
      'an item has an empty name in Spanish',
      ShopMother.json(ShopMother.item({ name: { es: ' ', en: 'New' } })),
    ],
    ['two items share an id', ShopMother.json(ShopMother.item({ id: ShopMother.theme }))],
    ['a price is 0', ShopMother.json(ShopMother.item({ price: 0 }))],
    ['the units are not an integer', ShopMother.json(ShopMother.item({ units: 1.5 }))],
    ['retired is not a boolean', ShopMother.json(ShopMother.item({ retired: 'yes' }))],
    ['a theme names a power', ShopMother.json(ShopMother.item({ power: ShopMother.bomb }))],
    ['a pack has no power', ShopMother.json(ShopMother.item({ kind: 'pack', units: 3 }))],
    [
      'a pack has one unit',
      ShopMother.json(
        ShopMother.item({ kind: 'pack', power: ShopMother.bomb, units: 1, look: undefined }),
      ),
    ],
    [
      'a pack has eleven units',
      ShopMother.json(
        ShopMother.item({ kind: 'pack', power: ShopMother.bomb, units: 11, look: undefined }),
      ),
    ],
    [
      'a pack names a power the catalog does not sell',
      ShopMother.json(
        ShopMother.item({ kind: 'pack', power: 'lines-laser', units: 3, look: undefined }),
      ),
    ],
  ])('should_fail_with_a_malformed_file_when_%s', (_case, json) => {
    // Act
    const parse = () => validateShopCatalog(mapShopItems(json));

    // Assert
    expect(parse).toThrow(MalformedFileError);
  });

  it('should_accept_a_pack_of_10_units_of_a_power_the_catalog_sells', () => {
    // Arrange
    const json = ShopMother.json(
      ShopMother.item({
        id: 'pack-bomb-10',
        kind: 'pack',
        power: ShopMother.bomb,
        units: 10,
        look: undefined,
      }),
    );

    // Act
    const catalog = validateShopCatalog(mapShopItems(json));

    // Assert
    expect(catalog.byId('pack-bomb-10')?.units).toBe(10);
  });
});
