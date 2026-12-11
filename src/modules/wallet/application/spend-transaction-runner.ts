import type { SpendEntry } from '../domain/wallet.js';
import type { ISpendHistory } from './spend-history.js';

/** What a batch of spends does inside its transaction. Every call uses the same transaction. */
export interface SpendUnitOfWork extends ISpendHistory {
  /**
   * Locks the row of the user in `users` until the transaction ends (`FOR UPDATE`). Two batches of the same user
   * wait for each other, so both cannot accept a purchase of the same theme or avatar (RN-TND-12, ARQ-04-API §7).
   */
  lockUser(userId: string): Promise<void>;

  /** Keeps new entries of the history; an id the user already has is skipped, never changed (RN-ECO-20, 30). */
  add(userId: string, entries: readonly SpendEntry[]): Promise<void>;
}

/** Port that runs the work of a batch in one transaction: all of it is saved or none of it (ARQ-04-API §7). */
export interface ISpendTransactionRunner {
  run<T>(work: (unit: SpendUnitOfWork) => Promise<T>): Promise<T>;
}
