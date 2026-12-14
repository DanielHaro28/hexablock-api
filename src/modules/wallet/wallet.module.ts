import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { USE_CASE_ASPECTS } from '../../common/config/aspects.module.js';
import type { UseCaseAspects } from '../../common/config/use-case-aspects.js';
import type { IProgressRepository } from '../progress/application/progress-repository.js';
import { ProgressModule } from '../progress/progress.module.js';
import { PROGRESS_REPOSITORY } from '../progress/progress.tokens.js';
import type { IEconomySource } from './application/economy-source.js';
import { GetWalletUseCase } from './application/get-wallet.use-case.js';
import { LoadEconomyUseCase } from './application/load-economy.use-case.js';
import { RecordSpendsUseCase } from './application/record-spends.use-case.js';
import type { IRewardSnapshotReader } from './application/reward-snapshot-reader.js';
import type { ISpendHistory } from './application/spend-history.js';
import type { ISpendSchemaChecker } from './application/spend-schema-checker.js';
import type { ISpendTransactionRunner } from './application/spend-transaction-runner.js';
import { WalletCalculator } from './application/wallet-calculator.js';
import { AjvSpendSchemaChecker } from './infrastructure/ajv-spend-schema-checker.js';
import { FileEconomySource } from './infrastructure/file-economy-source.js';
import { PrismaRewardSnapshotReader } from './infrastructure/prisma-reward-snapshot-reader.js';
import { PrismaSpendHistory } from './infrastructure/prisma-spend-history.js';
import { PrismaSpendTransactionRunner } from './infrastructure/prisma-spend-transaction-runner.js';
import { WalletController } from './presentation/wallet.controller.js';
import {
  ECONOMY_SOURCE,
  GET_WALLET,
  RECORD_SPENDS,
  REWARD_SNAPSHOT_READER,
  SPEND_HISTORY,
  SPEND_SCHEMA_CHECKER,
  SPEND_TRANSACTION_RUNNER,
} from './wallet.tokens.js';

/** The copies of the app's economy and catalog (RN-ECO-11, RN-TND-02); the image keeps `prisma/` next to `dist/`. */
const SEED_DIR = resolve(import.meta.dirname, '../../../prisma/seed');

/**
 * Composition root of `wallet` (layer 4): the ports are wired to their adapters, and the use cases to the ports.
 * The honey reads the stored progress through the `IProgressRepository` that `progress` exports, and reads the
 * published levels and preserved entitlements in one `REPEATABLE READ` snapshot (`IRewardSnapshotReader`).
 */
@Module({
  imports: [ProgressModule],
  controllers: [WalletController],
  providers: [
    PrismaSpendHistory,
    { provide: SPEND_HISTORY, useExisting: PrismaSpendHistory },
    PrismaSpendTransactionRunner,
    { provide: SPEND_TRANSACTION_RUNNER, useExisting: PrismaSpendTransactionRunner },
    PrismaRewardSnapshotReader,
    { provide: REWARD_SNAPSHOT_READER, useExisting: PrismaRewardSnapshotReader },
    // The files and the schema are read (C3) and validated through the application coordinator (C2 -> C1) once at startup
    {
      provide: ECONOMY_SOURCE,
      useFactory: () => {
        const reader = new FileEconomySource({
          economy: resolve(SEED_DIR, 'economy/economy.json'),
          catalog: resolve(SEED_DIR, 'shop/catalog.json'),
        });
        return new LoadEconomyUseCase(reader).execute();
      },
    },
    { provide: SPEND_SCHEMA_CHECKER, useFactory: () => AjvSpendSchemaChecker.create() },
    {
      provide: WalletCalculator,
      inject: [PROGRESS_REPOSITORY, ECONOMY_SOURCE, REWARD_SNAPSHOT_READER],
      useFactory: (
        progress: IProgressRepository,
        economy: IEconomySource,
        rewards: IRewardSnapshotReader,
      ) => new WalletCalculator(progress, economy, rewards),
    },
    {
      provide: GET_WALLET,
      inject: [SPEND_HISTORY, WalletCalculator, USE_CASE_ASPECTS],
      useFactory: (history: ISpendHistory, wallets: WalletCalculator, aspects: UseCaseAspects) =>
        aspects.logged('GetWallet', new GetWalletUseCase(history, wallets)),
    },
    {
      provide: RECORD_SPENDS,
      inject: [
        SPEND_SCHEMA_CHECKER,
        ECONOMY_SOURCE,
        SPEND_TRANSACTION_RUNNER,
        WalletCalculator,
        USE_CASE_ASPECTS,
      ],
      useFactory: (
        schema: ISpendSchemaChecker,
        economy: IEconomySource,
        transactions: ISpendTransactionRunner,
        wallets: WalletCalculator,
        aspects: UseCaseAspects,
      ) =>
        aspects.measured(
          'RecordSpends',
          new RecordSpendsUseCase(schema, economy, transactions, wallets),
        ),
    },
  ],
})
export class WalletModule {}
