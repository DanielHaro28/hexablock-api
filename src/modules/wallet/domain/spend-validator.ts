import { isCosmetic, type ShopCatalog } from './shop.js';
import type { SpendEntry } from './wallet.js';

/**
 * Why the server rejects one entry of a batch of spends (RN-ECO-33). Stable codes in kebab-case, read by the app:
 * - `negative-jars`: an entry never pays negative jars.
 * - `negative-units`: a purchase never takes units from the inventory.
 * - `unknown-item`: a purchase of an item the catalog does not have.
 * - `item-retired`: a purchase of an item that is no longer sold (RN-TND-03 and its edge case).
 * - `unknown-power`: a power that no item of the catalog gives.
 * - `price-mismatch`: jars that are not the price of the catalog (RN-TND-03): the item's price for a purchase; 0
 *   (from the inventory) or the price of one use without inventory for a power (RN-POD-11).
 * - `units-mismatch`: units that are not the item's for a purchase; −1 from the inventory or 0 when paid for a power.
 * - `cosmetic-already-bought`: a second purchase of a theme or an avatar (RN-TND-12).
 */
export type SpendRejection =
  | 'negative-jars'
  | 'negative-units'
  | 'unknown-item'
  | 'item-retired'
  | 'unknown-power'
  | 'price-mismatch'
  | 'units-mismatch'
  | 'cosmetic-already-bought';

/** What happened to one entry of a batch. */
export type SpendOutcome =
  | { readonly id: string; readonly status: 'accepted' }
  | { readonly id: string; readonly status: 'rejected'; readonly reason: SpendRejection };

/** The answer to a batch: one outcome per entry, in the order of the batch, and the new entries to keep. */
export interface SpendValidation {
  readonly outcomes: readonly SpendOutcome[];
  /** The accepted entries whose id the server did not have yet, once each: what the use case stores. */
  readonly toStore: readonly SpendEntry[];
}

/**
 * Validates a batch of spends entry by entry against the catalog and the entries already kept (RN-ECO-33, RN-TND-03,
 * 04, 12, 13). A pure function: it changes nothing.
 *
 * - A rejected entry does not invalidate the others of the batch (E-TND-3).
 * - The server keeps entries by id (RN-ECO-20, 30, 32): an entry whose id is already kept is accepted and changes
 *   nothing, even when it comes again in the same batch; the kept one counts.
 * - It does not check the balance or the inventory: two phones that spent offline are both kept and the balance may
 *   be negative (RN-ECO-32, E-ECO-3). The phone checks them before spending (RN-ECO-22).
 */
export function validateSpends(
  catalog: ShopCatalog,
  kept: readonly SpendEntry[],
  incoming: readonly SpendEntry[],
): SpendValidation {
  const known = new Map<string, SpendOutcome>(
    kept.map((entry) => [entry.id, { id: entry.id, status: 'accepted' }]),
  );
  const cosmetics = new Set(
    kept
      .filter((entry) => entry.kind === 'purchase' && isCosmeticItem(catalog, entry.item))
      .map((e) => e.item),
  );
  const outcomes: SpendOutcome[] = [];
  const toStore: SpendEntry[] = [];
  for (const entry of incoming) {
    const repeated = known.get(entry.id);
    if (repeated !== undefined) {
      outcomes.push(repeated);
      continue;
    }
    const reason = rejectionOf(entry, catalog, cosmetics);
    const outcome: SpendOutcome =
      reason === null
        ? { id: entry.id, status: 'accepted' }
        : { id: entry.id, status: 'rejected', reason };
    known.set(entry.id, outcome);
    outcomes.push(outcome);
    if (reason === null) {
      toStore.push(entry);
      if (entry.kind === 'purchase' && isCosmeticItem(catalog, entry.item))
        cosmetics.add(entry.item);
    }
  }
  return { outcomes, toStore };
}

function rejectionOf(
  entry: SpendEntry,
  catalog: ShopCatalog,
  cosmetics: ReadonlySet<string>,
): SpendRejection | null {
  if (entry.jars < 0) return 'negative-jars';
  return entry.kind === 'purchase'
    ? purchaseRejection(entry, catalog, cosmetics)
    : powerRejection(entry, catalog);
}

function purchaseRejection(
  entry: SpendEntry,
  catalog: ShopCatalog,
  cosmetics: ReadonlySet<string>,
): SpendRejection | null {
  if (entry.units < 0) return 'negative-units';
  const item = catalog.byId(entry.item);
  if (item === null) return 'unknown-item';
  if (item.retired) return 'item-retired';
  if (entry.jars !== item.price) return 'price-mismatch';
  if (entry.units !== item.units) return 'units-mismatch';
  if (isCosmetic(item.kind) && cosmetics.has(item.id)) return 'cosmetic-already-bought';
  return null;
}

/** A power is paid with one unit of the inventory (0 jars, −1 unit) or with its price (0 units), RN-POD-11. */
function powerRejection(entry: SpendEntry, catalog: ShopCatalog): SpendRejection | null {
  if (!catalog.knowsPower(entry.item)) return 'unknown-power';
  if (entry.jars === 0) return entry.units === -1 ? null : 'units-mismatch';
  if (entry.jars !== catalog.priceOfPower(entry.item)) return 'price-mismatch';
  return entry.units === 0 ? null : 'units-mismatch';
}

function isCosmeticItem(catalog: ShopCatalog, id: string): boolean {
  const item = catalog.byId(id);
  return item !== null && isCosmetic(item.kind);
}
