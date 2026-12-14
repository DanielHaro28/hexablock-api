import { expect } from '@jest/globals';
import type { AppConfig } from '../../../src/common/config/app-config.js';
import type { ValidatedLevel } from '../../../src/modules/levels/application/level-repository.js';
import { PrismaLevelRepository } from '../../../src/modules/levels/infrastructure/prisma-level-repository.js';
import type { GameProgress } from '../../../src/modules/progress/domain/progress.js';
import { PrismaProgressRepository } from '../../../src/modules/progress/infrastructure/prisma-progress-repository.js';
import { PrismaTransactionRunner } from '../../../src/modules/progress/infrastructure/prisma-transaction-runner.js';
import {
  WalletCalculator,
  type WalletView,
} from '../../../src/modules/wallet/application/wallet-calculator.js';
import { rewardOf } from '../../../src/modules/wallet/domain/reward-policy.js';
import { Wallet, type SpendEntry } from '../../../src/modules/wallet/domain/wallet.js';
import { PrismaRewardSnapshotReader } from '../../../src/modules/wallet/infrastructure/prisma-reward-snapshot-reader.js';
import { PrismaSpendTransactionRunner } from '../../../src/modules/wallet/infrastructure/prisma-spend-transaction-runner.js';
import { PrismaService } from '../../../src/prisma/prisma.service.js';
import { FixedEconomySource } from '../fixed-economy-source.js';
import { EconomyMother } from '../mothers/economy.mother.js';
import type { LevelJson } from '../mothers/level.mother.js';
import { ShopMother } from '../mothers/shop.mother.js';
import { UserMother } from '../mothers/user.mother.js';
import { IntegrationDatabase, storeLevel, storeUser } from './integration-database.js';

/**
 * Testing API for PostgreSQL concurrency between progress sync, level catalog updates, and wallet reads
 * (RN-COM-74, RN-ECO-12, RN-ECO-14, D-231). Uses two real `PrismaService` connections.
 */
export class RewardConcurrencyTestApi {
  private readonly economy = new FixedEconomySource(EconomyMother.config(), ShopMother.catalog());
  private readonly arrangements: (() => Promise<void>)[] = [];
  private userId = '';
  private updateBlockedWhileSyncOpen = false;
  private walletBeforeSpend: WalletView | undefined;
  private walletAfterSpend: WalletView | undefined;
  private inFlightWallet: { earned: number; inventory: Record<string, number> } | undefined;
  private postCommitWallet: WalletView | undefined;

  private constructor(private readonly prisma: PrismaService) {}

  static async start(): Promise<RewardConcurrencyTestApi> {
    return new RewardConcurrencyTestApi(await IntegrationDatabase.empty());
  }

  static close(): Promise<void> {
    return IntegrationDatabase.close();
  }

  givenTheUser(): this {
    this.arrangements.push(async () => {
      this.userId = await storeUser(this.prisma, UserMother.newUser());
    });
    return this;
  }

  givenThePublishedLevel(level: LevelJson): this {
    this.arrangements.push(async () => {
      await storeLevel(this.prisma, level);
    });
    return this;
  }

  givenTheStoredProgress(progress: GameProgress): this {
    this.arrangements.push(async () => {
      await this.prisma.progress.create({
        data: {
          userId: this.userId,
          gameId: progress.gameId,
          sections: progress.sections as unknown as object,
        },
      });
    });
    return this;
  }

  /**
   * Holds a progress sync transaction open after acquiring `lockLevels` (`FOR SHARE`) and `saveProgress`,
   * starts a concurrent `PrismaLevelRepository.update` (`FOR UPDATE`) on a second connection, verifies it
   * blocks until the sync commits, records a hammer spend, and reads the wallet before and after the spend.
   */
  async whenSyncAndCatalogUpdateRaceWithConsumedHammer(
    progress: GameProgress,
    updatedLevel: ValidatedLevel,
    spentHammer: SpendEntry,
  ): Promise<void> {
    await this.arrange();
    const config = { databaseUrl: process.env.DATABASE_URL ?? '' } as AppConfig;
    const clientSync = new PrismaService(config);
    const clientUpdate = new PrismaService(config);
    await Promise.all([clientSync.$connect(), clientUpdate.$connect()]);

    try {
      const txRunner = new PrismaTransactionRunner(clientSync);
      const levelRepo = new PrismaLevelRepository(clientUpdate);
      const syncWritten = Promise.withResolvers<void>();
      const allowSyncCommit = Promise.withResolvers<void>();

      const syncPromise = txRunner.run(async (unit) => {
        await unit.lockLevels([updatedLevel.id]);
        await unit.lockProgress(this.userId, progress.gameId);
        await unit.saveProgress(this.userId, progress);
        syncWritten.resolve();
        await allowSyncCommit.promise;
      });

      await syncWritten.promise;

      let updateSettled = false;
      const updatePromise = levelRepo.update(updatedLevel).then(() => {
        updateSettled = true;
      });

      await new Promise((resolve) => setTimeout(resolve, 50));
      this.updateBlockedWhileSyncOpen = !updateSettled;

      allowSyncCommit.resolve();
      await Promise.all([syncPromise, updatePromise]);

      const spendRunner = new PrismaSpendTransactionRunner(this.prisma);
      await spendRunner.run(async (unit) => {
        await unit.lockUser(this.userId);
        await unit.add(this.userId, [spentHammer]);
      });

      const calculator = new WalletCalculator(
        new PrismaProgressRepository(this.prisma),
        this.economy,
        new PrismaRewardSnapshotReader(this.prisma),
      );
      this.walletBeforeSpend = await calculator.walletOf(this.userId, []);
      this.walletAfterSpend = await calculator.walletOf(this.userId, [spentHammer]);
    } finally {
      await Promise.all([clientSync.$disconnect(), clientUpdate.$disconnect()]);
    }
  }

  /**
   * Executes a `REPEATABLE READ` reward snapshot read on connection 1 and commits a catalog update on
   * connection 2 between the `user_level_entitlements` query and the `levels` query.
   */
  async whenCatalogUpdatesBetweenEntitlementsAndLevelsReads(
    updatedLevel: ValidatedLevel,
  ): Promise<void> {
    await this.arrange();
    const config = { databaseUrl: process.env.DATABASE_URL ?? '' } as AppConfig;
    const clientUpdate = new PrismaService(config);
    await clientUpdate.$connect();

    try {
      const snapshotReader = new PrismaRewardSnapshotReader(this.prisma);
      const levelRepo = new PrismaLevelRepository(clientUpdate);
      const progressRepo = new PrismaProgressRepository(this.prisma);

      const progress = await progressRepo.findAllOf(this.userId);
      const snapshot = await snapshotReader.readForUser(
        this.userId,
        [updatedLevel.id],
        async () => {
          await levelRepo.update(updatedLevel);
        },
      );

      const inFlight = Wallet.of({
        earnings: rewardOf(progress, snapshot.levels, this.economy.config(), snapshot.entitlements),
        entries: [],
        catalog: this.economy.catalog(),
      });
      this.inFlightWallet = {
        earned: inFlight.earned,
        inventory: Object.fromEntries(inFlight.inventory),
      };

      const calculator = new WalletCalculator(progressRepo, this.economy, snapshotReader);
      this.postCommitWallet = await calculator.walletOf(this.userId, []);
    } finally {
      await clientUpdate.$disconnect();
    }
  }

  thenTheCatalogUpdateBlockedUntilSyncCommitted(): void {
    expect(this.updateBlockedWhileSyncOpen).toBe(true);
  }

  thenTheWalletBeforeSpendHad(expected: {
    earned: number;
    inventory: Record<string, number>;
  }): void {
    expect(this.walletBeforeSpend).toMatchObject(expected);
    expect(this.walletBeforeSpend?.inventory).toEqual(expected.inventory);
  }

  thenTheWalletAfterSpendHas(expected: {
    earned: number;
    inventory: Record<string, number>;
  }): void {
    expect(this.walletAfterSpend).toMatchObject(expected);
    expect(this.walletAfterSpend?.inventory).toEqual(expected.inventory);
  }

  async thenTheEntitlementWasPreserved(
    gameId: string,
    topology: string,
    levelId: string,
    expected: { orders: number[]; variant: Record<string, unknown> },
  ): Promise<void> {
    const row = await this.prisma.userLevelEntitlement.findUnique({
      where: { userId_gameId_topology_levelId: { userId: this.userId, gameId, topology, levelId } },
    });
    expect(row).not.toBeNull();
    expect(row?.orders).toEqual(expected.orders);
    expect(row?.variant).toMatchObject(expected.variant);
  }

  thenBothReadsSawConsistentRewards(expected: {
    earned: number;
    inventory: Record<string, number>;
  }): void {
    expect(this.inFlightWallet).toEqual(expected);
    expect(this.postCommitWallet).toMatchObject(expected);
    expect(this.postCommitWallet?.inventory).toEqual(expected.inventory);
  }

  private async arrange(): Promise<void> {
    for (const arrangement of this.arrangements.splice(0)) await arrangement();
  }
}
