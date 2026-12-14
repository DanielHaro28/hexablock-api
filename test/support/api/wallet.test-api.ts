import { expect } from '@jest/globals';
import type { FieldError } from '../../../src/common/domain/domain-error.js';
import type { CatalogEntry } from '../../../src/modules/levels/application/level-catalog.js';
import type { GameProgress } from '../../../src/modules/progress/domain/progress.js';
import { GetWalletUseCase } from '../../../src/modules/wallet/application/get-wallet.use-case.js';
import {
  RecordSpendsUseCase,
  type SpendResult,
} from '../../../src/modules/wallet/application/record-spends.use-case.js';
import {
  WalletCalculator,
  type WalletView,
} from '../../../src/modules/wallet/application/wallet-calculator.js';
import type { RewardLevel } from '../../../src/modules/wallet/domain/reward-policy.js';
import type { SpendOutcome } from '../../../src/modules/wallet/domain/spend-validator.js';
import type { SpendEntry } from '../../../src/modules/wallet/domain/wallet.js';
import { InMemoryLevelCatalog } from '../fake-level-catalog.js';
import { InMemoryProgressRepository } from '../fake-progress-repository.js';
import { FakeSpendSchemaChecker } from '../fake-spend-schema-checker.js';
import { FixedEconomySource } from '../fixed-economy-source.js';
import { InMemorySpendStore } from '../in-memory-spend-store.js';
import { EconomyMother } from '../mothers/economy.mother.js';
import { ShopMother } from '../mothers/shop.mother.js';
import type { SpendResultJson, WalletJson } from '../mothers/wallet.mother.js';

/** A batch the test sends before its own, to prepare what is kept. */
interface EarlierBatch {
  readonly userId: string;
  readonly entries: readonly SpendEntry[];
}

/**
 * The honey wallet of the users, read and changed through its use cases, as a test sees it (ECO-03, RN-ECO-21, 30
 * to 34, D-231, ESTRATEGIA-PRUEBAS §5.1).
 *
 * `given…` stores progress, publishes the levels the honey reads, keeps spends, sends earlier batches or makes the
 * schema fail, and returns this API so the calls chain; a single `when…` reads the wallet or sends one batch;
 * `then…` checks what is visible from outside: the answer, the error, the kept history and what was locked or read.
 * It hides the fakes and the construction of `GetWalletUseCase` and `RecordSpendsUseCase`, which use the real
 * economy of `prisma/seed/economy/` and the real catalog of `prisma/seed/shop/`.
 */
export class WalletTestApi {
  private readonly stored = new Map<string, GameProgress[]>();
  private readonly levels = new InMemoryLevelCatalog();
  private readonly spends = new InMemorySpendStore();
  private readonly economy = new FixedEconomySource(EconomyMother.config(), ShopMother.catalog());
  private readonly earlierBatches: EarlierBatch[] = [];
  private schemaErrors: readonly FieldError[] = [];
  private progress = new InMemoryProgressRepository();
  private earlierAnswer: SpendResult | undefined;
  private keptBefore: SpendEntry[] = [];
  private answer: unknown;
  private error: unknown;

  givenTheStoredProgressOf(userId: string, ...games: readonly GameProgress[]): this {
    this.stored.set(userId, [...(this.stored.get(userId) ?? []), ...games]);
    return this;
  }

  /** Publishes the levels whose place and `variant` section the honey reads (D-274); the topology is in the id. */
  givenThePublishedLevels(...levels: readonly RewardLevel[]): this {
    for (const level of levels) {
      this.levels.publish(
        level.id,
        level.gameId as CatalogEntry['gameId'],
        level.id.split('-')[1] as CatalogEntry['topology'],
        { order: level.order, variant: { ...level.variant } },
      );
    }
    return this;
  }

  /** The profile of E-ECO-1 for `userId`: its progress and its published levels, 134 jars and one Bomb. */
  givenTheProfileOfEco1(userId: string): this {
    return this.givenThePublishedLevels(...EconomyMother.eco1Levels()).givenTheStoredProgressOf(
      userId,
      ...EconomyMother.eco1Profile(),
    );
  }

  /** Entries the server already keeps for `userId`. */
  givenTheKeptSpendsOf(userId: string, ...entries: readonly SpendEntry[]): this {
    this.spends.keep(userId, ...entries);
    return this;
  }

  /** A batch that `userId` already sent before the one of the `when…`. */
  givenTheUserAlreadySent(userId: string, ...entries: readonly SpendEntry[]): this {
    this.earlierBatches.push({ userId, entries });
    return this;
  }

  /** The body does not fit `spendBatch`. */
  givenTheBodyBreaksTheSchema(...errors: readonly FieldError[]): this {
    this.schemaErrors = errors;
    return this;
  }

  async whenTheUserAsksForTheirWallet(userId: string): Promise<void> {
    await this.run(() => new GetWalletUseCase(this.spends, this.calculator()).execute({ userId }));
  }

  /** `userId` sends a batch with these entries. */
  async whenTheUserSends(userId: string, ...entries: readonly SpendEntry[]): Promise<void> {
    await this.whenTheUserSendsTheBody(userId, { entries });
  }

  /** `userId` sends `body`, as it is. */
  async whenTheUserSendsTheBody(userId: string, body: unknown): Promise<void> {
    const record = new RecordSpendsUseCase(
      new FakeSpendSchemaChecker(this.schemaErrors),
      this.economy,
      this.spends,
      this.calculator(),
    );
    for (const earlier of this.earlierBatches) {
      this.earlierAnswer = await record.execute({
        userId: earlier.userId,
        body: { entries: earlier.entries },
      });
    }
    this.keptBefore = this.spends.keptOf(userId);
    await this.run(() => record.execute({ userId, body }));
  }

  /** The wallet answered, exactly (a read, or the one inside the answer to a batch). */
  thenTheWalletIs(expected: WalletJson): void {
    expect(this.error).toBeUndefined();
    expect(this.wallet()).toEqual(expected);
  }

  /** `earned`, `spent` and `balance` of the wallet answered. */
  thenTheHoneyIs(honey: { earned: number; spent: number; balance: number }): void {
    const { earned, spent, balance } = this.wallet();
    expect({ earned, spent, balance }).toEqual(honey);
  }

  thenTheInventoryIs(inventory: Readonly<Record<string, number>>): void {
    expect(this.wallet().inventory).toEqual(inventory);
  }

  thenTheHistoryIs(...entries: readonly SpendEntry[]): void {
    expect(this.wallet().history).toEqual(entries);
  }

  /** The whole answer to a batch. */
  thenTheAnswerIs(expected: SpendResultJson): void {
    expect(this.error).toBeUndefined();
    expect(this.answer).toEqual(expected);
  }

  thenTheResultsAre(...outcomes: readonly SpendOutcome[]): void {
    expect(this.error).toBeUndefined();
    expect((this.answer as SpendResult).results).toEqual(outcomes);
  }

  thenTheKeptSpendsOf(userId: string, ...entries: readonly SpendEntry[]): void {
    expect(this.spends.keptOf(userId)).toEqual(entries);
  }

  /** The batch answered what the earlier one answered and kept nothing new. */
  thenTheBatchChangedNothing(userId: string): void {
    expect(this.answer).toEqual(this.earlierAnswer);
    expect(this.spends.keptOf(userId)).toEqual(this.keptBefore);
  }

  /** The batch of the `when…` added nothing to the history. */
  thenNothingWasAdded(): void {
    expect(this.spends.added.slice(this.earlierBatches.length)).toEqual([]);
  }

  /** The rows of the users that were locked, in order (SEC-API-01). */
  thenTheLockedUsersWere(...userIds: readonly string[]): void {
    expect(this.spends.locked).toEqual(userIds);
  }

  /** Only the progress and the history of `userId` were read (SEC-API-01). */
  thenOnlyTheDataOfTheUserWasRead(userId: string): void {
    expect(this.progress.queriedFor).toEqual([userId]);
    expect(this.spends.readFor).toEqual([userId]);
  }

  /** The catalog was asked once, for the details of these levels. */
  thenTheLevelsAskedWere(...levelIds: readonly string[]): void {
    expect(this.levels.askedForDetails.map((ids) => [...ids].sort())).toEqual([levelIds]);
  }

  thenItIsRejectedWith(type: abstract new (...args: never[]) => Error): void {
    expect(this.error).toBeInstanceOf(type);
  }

  thenTheErrorsAre(...errors: readonly FieldError[]): void {
    expect(this.error).toMatchObject({ errors });
  }

  /** No transaction started, so nothing was locked nor kept. */
  thenTheBatchNeverStarted(): void {
    expect(this.spends.runs).toBe(0);
  }

  private calculator(): WalletCalculator {
    this.progress = new InMemoryProgressRepository(this.stored);
    return new WalletCalculator(this.progress, this.economy, {
      readForUser: async (_userId, levelIds) => ({
        levels: await this.levels.findDetailsByIds(levelIds),
        entitlements: [],
      }),
    });
  }

  private wallet(): WalletView {
    const answer = this.answer as WalletView | SpendResult;
    return 'wallet' in answer ? answer.wallet : answer;
  }

  private async run(action: () => Promise<unknown>): Promise<void> {
    try {
      this.answer = await action();
    } catch (error) {
      this.error = error;
    }
  }
}
