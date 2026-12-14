import { expect } from '@jest/globals';
import type {
  IEconomyFileReader,
  MappedEconomyData,
} from '../../../src/modules/wallet/application/economy-file-reader.js';
import type { IEconomySource } from '../../../src/modules/wallet/application/economy-source.js';
import { LoadEconomyUseCase } from '../../../src/modules/wallet/application/load-economy.use-case.js';
import type { EconomyConfig } from '../../../src/modules/wallet/domain/economy.js';
import { MalformedFileError } from '../../../src/modules/wallet/domain/malformed-file.error.js';
import type { ShopItem } from '../../../src/modules/wallet/domain/shop.js';

class FakeEconomyFileReader implements IEconomyFileReader {
  constructor(private readonly data: MappedEconomyData) {}

  async read(): Promise<MappedEconomyData> {
    return this.data;
  }
}

/**
 * Testing API for loading economy and shop configuration at startup (D-231, ESTRATEGIA-PRUEBAS §5.1).
 */
export class EconomyLoaderTestApi {
  private economy: EconomyConfig | undefined;
  private items: readonly ShopItem[] = [];
  private loaded: IEconomySource | undefined;
  private error: unknown;

  givenTheMappedFiles(economy: EconomyConfig, items: readonly ShopItem[]): this {
    this.economy = economy;
    this.items = items;
    return this;
  }

  async whenTheEconomyIsLoaded(): Promise<void> {
    if (this.economy === undefined) throw new Error('economy must be given before loading');
    const reader = new FakeEconomyFileReader({ economy: this.economy, items: this.items });
    try {
      this.loaded = await new LoadEconomyUseCase(reader).execute();
    } catch (error) {
      this.error = error;
    }
  }

  thenTheEconomyAndCatalogAreLoaded(): void {
    expect(this.error).toBeUndefined();
    expect(this.loaded?.config().startingGift).toBeGreaterThanOrEqual(0);
    expect(this.loaded?.catalog().items.length).toBeGreaterThan(0);
  }

  thenItFailsWithMalformedFile(): void {
    expect(this.error).toBeInstanceOf(MalformedFileError);
  }
}
