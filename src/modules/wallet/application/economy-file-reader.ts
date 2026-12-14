import type { EconomyConfig } from '../domain/economy.js';
import type { ShopItem } from '../domain/shop.js';

/** Mapped domain data read from the economy and shop catalog files (C3 -> C2). */
export interface MappedEconomyData {
  readonly economy: EconomyConfig;
  readonly items: readonly ShopItem[];
}

/**
 * Port for reading and mapping the economy and shop files from storage (layer 2).
 * File I/O and JSON parsing/mapping belong to the infrastructure adapter implementing this port.
 */
export interface IEconomyFileReader {
  read(): Promise<MappedEconomyData>;
}
