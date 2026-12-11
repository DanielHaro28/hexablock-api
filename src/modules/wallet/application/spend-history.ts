import type { SpendEntry } from '../domain/wallet.js';

/** Port of the kept spend history, to read it (ARQ-03-API §3, ARQ-04-API §7). The Prisma adapter is in `infrastructure/`. */
export interface ISpendHistory {
  /**
   * Every entry kept for `userId`, oldest first (by `createdAt`, then `id`). A user without spends has an empty
   * list. Only this user's rows: the id comes from the JWT (SEC-API-01).
   */
  findAllOf(userId: string): Promise<SpendEntry[]>;
}
