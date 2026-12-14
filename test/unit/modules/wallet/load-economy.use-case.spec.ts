import { describe, it } from '@jest/globals';
import { mapShopItems } from '../../../../src/modules/wallet/infrastructure/shop-json-mapper.js';
import { EconomyLoaderTestApi } from '../../../support/api/economy-loader.test-api.js';
import { EconomyMother } from '../../../support/mothers/economy.mother.js';
import { ShopMother } from '../../../support/mothers/shop.mother.js';

describe('RN-TND-04 · LoadEconomyUseCase', () => {
  it('should_coordinate_mapping_and_domain_invariants_when_files_are_valid', async () => {
    // Arrange
    const loader = new EconomyLoaderTestApi().givenTheMappedFiles(
      EconomyMother.config(),
      mapShopItems(ShopMother.json()),
    );

    // Act
    await loader.whenTheEconomyIsLoaded();

    // Assert
    loader.thenTheEconomyAndCatalogAreLoaded();
  });

  it('should_fail_startup_when_a_pack_is_out_of_range', async () => {
    // Arrange
    const loader = new EconomyLoaderTestApi().givenTheMappedFiles(
      EconomyMother.config(),
      mapShopItems(
        ShopMother.json(
          ShopMother.item({ id: 'pack-bad', kind: 'pack', power: ShopMother.hammer, units: 1 }),
        ),
      ),
    );

    // Act
    await loader.whenTheEconomyIsLoaded();

    // Assert
    loader.thenItFailsWithMalformedFile();
  });

  it('should_fail_startup_when_a_pack_names_a_power_without_individual_sale', async () => {
    // Arrange
    const loader = new EconomyLoaderTestApi().givenTheMappedFiles(
      EconomyMother.config(),
      mapShopItems(
        ShopMother.json(
          ShopMother.item({ id: 'pack-orphan', kind: 'pack', power: 'unknown-power', units: 3 }),
        ),
      ),
    );

    // Act
    await loader.whenTheEconomyIsLoaded();

    // Assert
    loader.thenItFailsWithMalformedFile();
  });
});
