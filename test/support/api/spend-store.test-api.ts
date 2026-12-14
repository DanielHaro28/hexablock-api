import { expect } from '@jest/globals';
import { UnauthorizedError } from '../../../src/common/domain/domain-error.js';
import type { SpendEntry } from '../../../src/modules/wallet/domain/wallet.js';
import { PrismaSpendHistory } from '../../../src/modules/wallet/infrastructure/prisma-spend-history.js';
import { PrismaSpendTransactionRunner } from '../../../src/modules/wallet/infrastructure/prisma-spend-transaction-runner.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { UserMother } from '../mothers/user.mother.js';
import { IntegrationDatabase, storeUser } from './integration-database.js';

/** The public name of the player whose work runs unless a test names another one. */
const ANA = 'AnaP';

/**
 * The spend history in PostgreSQL, kept by `PrismaSpendTransactionRunner` and read by `PrismaSpendHistory`, as a
 * test sees it (ARQ-04-API §7, D-231, ESTRATEGIA-PRUEBAS §5.1).
 *
 * `start()` empties the database and registers AnaP, whose work runs unless a test names another player; `given…`
 * registers players or keeps entries in earlier units of work, and returns this API so the calls chain; a single
 * `when…` keeps entries, runs units of work at once, or deletes the account; `then…` checks what is read back and
 * what is stored. It hides the connection and the construction of the adapters.
 */
export class SpendStoreTestApi {
  private readonly runner: PrismaSpendTransactionRunner;
  private readonly history: PrismaSpendHistory;
  private readonly arrangements: (() => Promise<void>)[] = [];
  private readonly userIds = new Map<string, string>();
  private error: unknown;

  private constructor(private readonly prisma: PrismaService) {
    this.runner = new PrismaSpendTransactionRunner(prisma);
    this.history = new PrismaSpendHistory(prisma);
  }

  /** A new API over an empty database where AnaP is registered. */
  static async start(): Promise<SpendStoreTestApi> {
    const api = new SpendStoreTestApi(await IntegrationDatabase.empty());
    await api.userIdOf(ANA);
    return api;
  }

  static close(): Promise<void> {
    return IntegrationDatabase.close();
  }

  /** Another registered player, known by the public name. */
  givenThePlayer(name: string): this {
    this.arrangements.push(async () => {
      await this.userIdOf(name);
    });
    return this;
  }

  /** An earlier unit of work of the player (AnaP by default) kept these entries. */
  givenTheKeptEntries(entries: readonly SpendEntry[], name = ANA): this {
    this.arrangements.push(() => this.add(name, entries));
    return this;
  }

  /** A unit of work of the player (AnaP by default) that locks the user and keeps these entries. */
  async whenTheEntriesAreKept(entries: readonly SpendEntry[], name = ANA): Promise<void> {
    await this.arrange();
    await this.add(name, entries);
  }

  /** A unit of work of AnaP that keeps the entries, then fails. */
  async whenTheWorkFailsAfterKeeping(
    entries: readonly SpendEntry[],
    message: string,
  ): Promise<void> {
    await this.arrange();
    try {
      await this.runner.run(async (unit) => {
        await unit.lockUser(this.idOf(ANA));
        await unit.add(this.idOf(ANA), entries);
        throw new Error(message);
      });
    } catch (error) {
      this.error = error;
    }
  }

  /**
   * Two batches of AnaP that buy the same item, as `RecordSpendsUseCase` does with a cosmetic (RN-TND-12): each locks
   * the user, reads the history and keeps its entry only if no kept entry bought that item. The first one reads and
   * then waits; the second one starts, and the first one goes on only when the second has ended or is waiting for
   * a lock. Without the lock both would read an empty history and both would keep their entry.
   */
  async whenASecondBatchBuysTheSameItemWhileTheFirstHasRead(
    first: SpendEntry,
    second: SpendEntry,
  ): Promise<void> {
    await this.arrange();
    const userId = this.idOf(ANA);
    let firstHasRead: () => void = () => undefined;
    const read = new Promise<void>((resolve) => (firstHasRead = resolve));
    let goOn: () => void = () => undefined;
    const released = new Promise<void>((resolve) => (goOn = resolve));

    const buyOnce = (entry: SpendEntry, afterReading: () => Promise<void>) =>
      this.runner.run(async (unit) => {
        await unit.lockUser(userId);
        const kept = await unit.findAllOf(userId);
        await afterReading();
        if (!kept.some((other) => other.item === entry.item)) await unit.add(userId, [entry]);
      });

    const firstBatch = buyOnce(first, () => {
      firstHasRead();
      return released;
    });
    await read;
    const secondBatch = buyOnce(second, () => Promise.resolve());
    await Promise.race([secondBatch, this.someoneWaitsForALock()]);
    goOn();
    await Promise.all([firstBatch, secondBatch]);
  }

  async whenTheAccountIsDeleted(): Promise<void> {
    await this.arrange();
    await this.prisma.user.delete({ where: { id: this.idOf(ANA) } });
  }

  async whenAnUnknownUserIsLocked(userId = '00000000-0000-4000-8000-000000000000'): Promise<void> {
    await this.arrange();
    try {
      await this.runner.run((unit) => unit.lockUser(userId));
    } catch (error) {
      this.error = error;
    }
  }

  /** What `PrismaSpendHistory` reads back for the player (AnaP by default), in its order. */
  async thenTheHistoryIs(entries: readonly SpendEntry[], name = ANA): Promise<void> {
    expect(await this.history.findAllOf(this.idOf(name))).toEqual(entries);
  }

  /** The ids `PrismaSpendHistory` reads back for AnaP, in its order. */
  async thenTheHistoryIdsAre(...ids: readonly string[]): Promise<void> {
    expect((await this.history.findAllOf(this.idOf(ANA))).map((entry) => entry.id)).toEqual(ids);
  }

  /** What a unit of work reads back for AnaP inside its transaction. */
  async thenTheUnitOfWorkReads(entries: readonly SpendEntry[]): Promise<void> {
    expect(await this.runner.run((unit) => unit.findAllOf(this.idOf(ANA)))).toEqual(entries);
  }

  async thenTheNumberOfKeptEntriesIs(count: number): Promise<void> {
    expect(await this.prisma.spendEntry.count()).toBe(count);
  }

  thenItFailedWith(message: string): void {
    expect(this.error).toBeInstanceOf(Error);
    expect((this.error as Error).message).toContain(message);
  }

  thenItFailedWithInvalidToken(): void {
    expect(this.error).toBeInstanceOf(UnauthorizedError);
    expect((this.error as UnauthorizedError).invalidToken).toBe(true);
  }

  /** Resolves once some connection of this database waits for a lock (`pg_stat_activity`), checked every 10 ms. */
  private async someoneWaitsForALock(): Promise<void> {
    for (;;) {
      const [row] = await this.prisma.$queryRaw<{ waiting: bigint }[]>`
        SELECT count(*) AS waiting FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`;
      if ((row?.waiting ?? 0n) > 0n) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  private async add(name: string, entries: readonly SpendEntry[]): Promise<void> {
    await this.runner.run(async (unit) => {
      await unit.lockUser(this.idOf(name));
      await unit.add(this.idOf(name), entries);
    });
  }

  private async arrange(): Promise<void> {
    for (const arrangement of this.arrangements.splice(0)) await arrangement();
  }

  private async userIdOf(name: string): Promise<string> {
    const userId =
      this.userIds.get(name) ?? (await storeUser(this.prisma, UserMother.player(name)));
    this.userIds.set(name, userId);
    return userId;
  }

  private idOf(name: string): string {
    const userId = this.userIds.get(name);
    if (userId === undefined) throw new Error(`${name} is not registered`);
    return userId;
  }
}
