import type { SpendEntry } from '../../../src/modules/wallet/domain/wallet.js';

/** When the entries of the tests were made, unless a test says otherwise. */
const CREATED_AT = '2026-12-10T15:00:00.000Z';

let next = 0;

/** A new UUID for each entry that does not name its id, so two entries are two spends. */
function newId(): string {
  next += 1;
  return `00000000-0000-4000-8000-${next.toString(16).padStart(12, '0')}`;
}

/**
 * Valid entries of the spend history for the tests (D-231, ESTRATEGIA-PRUEBAS §5.1), the same as the app's
 * `SpendEntryMother`: a purchase, a power paid with honey and a power used from the inventory (RN-POD-11).
 */
export class SpendEntryMother {
  /** Buying `item` for `jars`, which adds `units` to the inventory. */
  static purchase(
    item: string,
    { jars, units = 1, id = newId() }: { jars: number; units?: number; id?: string },
  ): SpendEntry {
    return { id, kind: 'purchase', item, jars, units, createdAt: CREATED_AT };
  }

  /** Using the power `item` paying `jars` of honey: no unit of the inventory (RN-POD-11). */
  static powerPaid(
    item: string,
    { jars, units = 0, id = newId() }: { jars: number; units?: number; id?: string },
  ): SpendEntry {
    return { id, kind: 'power', item, jars, units, createdAt: CREATED_AT };
  }

  /** Using the power `item` from the inventory: no honey, one unit less (RN-POD-11). */
  static powerFromInventory(
    item: string,
    { units = -1, id = newId() }: { units?: number; id?: string } = {},
  ): SpendEntry {
    return { id, kind: 'power', item, jars: 0, units, createdAt: CREATED_AT };
  }

  /** `entry`, made on the phone at `createdAt` (ISO 8601 UTC). */
  static madeAt(entry: SpendEntry, createdAt: string): SpendEntry {
    return { ...entry, createdAt };
  }
}
