import type { ISpendHistory } from '../../src/modules/wallet/application/spend-history.js';
import type {
  ISpendTransactionRunner,
  SpendUnitOfWork,
} from '../../src/modules/wallet/application/spend-transaction-runner.js';
import type { SpendEntry } from '../../src/modules/wallet/domain/wallet.js';

/**
 * Hand-written fake of `ISpendHistory` and `ISpendTransactionRunner` (D-56): the kept entries of each user in
 * memory, oldest first (by `createdAt`, then `id`). The work of a transaction runs on a copy that replaces the real
 * data only if the work ends without an error, like a database that rolls back.
 */
export class InMemorySpendStore implements ISpendHistory, ISpendTransactionRunner {
  /** The users whose history was read outside a transaction, in order. */
  readonly readFor: string[] = [];
  /** The users whose row was locked, in order. */
  readonly locked: string[] = [];
  /** Every call to `add`, in order. */
  readonly added: { userId: string; entries: SpendEntry[] }[] = [];
  runs = 0;
  private entries = new Map<string, SpendEntry[]>();

  /** Entries already kept for `userId`. */
  keep(userId: string, ...entries: readonly SpendEntry[]): void {
    this.entries.set(userId, addTo(this.entries.get(userId) ?? [], entries));
  }

  /** What is kept for `userId`, oldest first. */
  keptOf(userId: string): SpendEntry[] {
    return structuredClone(this.entries.get(userId) ?? []);
  }

  findAllOf(userId: string): Promise<SpendEntry[]> {
    this.readFor.push(userId);
    return Promise.resolve(this.keptOf(userId));
  }

  async run<T>(work: (unit: SpendUnitOfWork) => Promise<T>): Promise<T> {
    this.runs++;
    const copy = new Map(structuredClone([...this.entries]));
    const unit: SpendUnitOfWork = {
      lockUser: (userId) => {
        this.locked.push(userId);
        return Promise.resolve();
      },
      findAllOf: (userId) => Promise.resolve(structuredClone(copy.get(userId) ?? [])),
      add: (userId, entries) => {
        this.added.push({ userId, entries: structuredClone([...entries]) });
        copy.set(userId, addTo(copy.get(userId) ?? [], entries));
        return Promise.resolve();
      },
    };
    const result = await work(unit);
    this.entries = copy;
    return result;
  }
}

/** `kept` with the entries whose id it does not have yet, oldest first. */
function addTo(kept: readonly SpendEntry[], entries: readonly SpendEntry[]): SpendEntry[] {
  const ids = new Set(kept.map((entry) => entry.id));
  const all = [...kept, ...structuredClone(entries.filter((entry) => !ids.has(entry.id)))];
  return all.sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id),
  );
}
