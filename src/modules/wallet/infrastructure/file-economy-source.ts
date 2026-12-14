import { readFile } from 'node:fs/promises';
import type { IEconomyFileReader, MappedEconomyData } from '../application/economy-file-reader.js';
import { mapEconomyConfig } from './economy-json-mapper.js';
import { mapShopItems } from './shop-json-mapper.js';

/**
 * Infrastructure adapter of `IEconomyFileReader` (layer 3): reads `economy.json` and `catalog.json` from disk
 * and maps their JSON payloads into domain structures. Catalog-wide validation runs in layer 2 (`LoadEconomyUseCase`).
 */
export class FileEconomySource implements IEconomyFileReader {
  constructor(
    private readonly files: {
      readonly economy: string;
      readonly catalog: string;
    },
  ) {}

  async read(): Promise<MappedEconomyData> {
    const [economyRaw, catalogRaw] = await Promise.all([
      readJson(this.files.economy),
      readJson(this.files.catalog),
    ]);
    return {
      economy: mapEconomyConfig(economyRaw),
      items: mapShopItems(catalogRaw),
    };
  }
}

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8')) as unknown;
}
