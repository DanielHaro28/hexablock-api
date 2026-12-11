import { readFile } from 'node:fs/promises';
import type { IEconomySource } from '../application/economy-source.js';
import type { EconomyConfig } from '../domain/economy.js';
import { parseEconomyConfig } from '../domain/economy-json.js';
import { parseShopCatalog } from '../domain/shop-json.js';
import type { ShopCatalog } from '../domain/shop.js';

/**
 * Adapter of `IEconomySource`: `economy.json` and `catalog.json`, the copies of the app's files in `prisma/seed/`
 * (copied next to the code in the image). Both are read and checked once, when the application starts: a broken
 * file stops the start (`MalformedFileError`), it is never a player's problem.
 */
export class FileEconomySource implements IEconomySource {
  private constructor(
    private readonly economy: EconomyConfig,
    private readonly shop: ShopCatalog,
  ) {}

  static async load(files: {
    readonly economy: string;
    readonly catalog: string;
  }): Promise<FileEconomySource> {
    return new FileEconomySource(
      parseEconomyConfig(await readJson(files.economy)),
      parseShopCatalog(await readJson(files.catalog)),
    );
  }

  config(): EconomyConfig {
    return this.economy;
  }

  catalog(): ShopCatalog {
    return this.shop;
  }
}

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8')) as unknown;
}
