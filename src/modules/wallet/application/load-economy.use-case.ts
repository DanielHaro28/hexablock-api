import type { UseCase } from '../../../common/application/use-case.js';
import type { EconomyConfig } from '../domain/economy.js';
import { type ShopCatalog, validateShopCatalog } from '../domain/shop.js';
import type { IEconomyFileReader } from './economy-file-reader.js';
import type { IEconomySource } from './economy-source.js';

/**
 * Coordinates loading and validating the economy configuration and shop catalog at startup (layer 2):
 * reads the mapped data through `IEconomyFileReader` (C3) and enforces the domain invariants (C1, RN-TND-04).
 */
export class LoadEconomyUseCase implements UseCase<void, IEconomySource> {
  constructor(private readonly reader: IEconomyFileReader) {}

  async execute(): Promise<IEconomySource> {
    const { economy, items } = await this.reader.read();
    const catalog = validateShopCatalog(items);
    return new InMemoryEconomySource(economy, catalog);
  }
}

class InMemoryEconomySource implements IEconomySource {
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
