import type { EconomyConfig } from '../domain/economy.js';
import type { ShopCatalog } from '../domain/shop.js';

/**
 * Port of the economy configuration and the shop catalog (RN-ECO-11, 14, RN-TND-02): the copies of the app's files
 * in `prisma/seed/` (ARQ-04-API §7). They are part of the build, so the adapter reads them once, at startup.
 */
export interface IEconomySource {
  /** What the progress earns and which achievements give a free use (`economy.json`). */
  config(): EconomyConfig;

  /** What the shop sells, and at which price (`catalog.json`). */
  catalog(): ShopCatalog;
}
