import type { IEconomySource } from '../../src/modules/wallet/application/economy-source.js';
import type { EconomyConfig } from '../../src/modules/wallet/domain/economy.js';
import type { ShopCatalog } from '../../src/modules/wallet/domain/shop.js';

/** Hand-written stub of `IEconomySource` (D-56): the configuration and the catalog a test gives it. */
export class FixedEconomySource implements IEconomySource {
  constructor(
    private readonly economy: EconomyConfig,
    private readonly shop: ShopCatalog,
  ) {}

  config(): EconomyConfig {
    return this.economy;
  }

  catalog(): ShopCatalog {
    return this.shop;
  }
}
