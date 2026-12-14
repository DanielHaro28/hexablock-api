import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { USE_CASE_ASPECTS } from '../../common/config/aspects.module.js';
import type { UseCaseAspects } from '../../common/config/use-case-aspects.js';
import type { ILevelCatalog } from '../levels/application/level-catalog.js';
import { LevelsModule } from '../levels/levels.module.js';
import { LEVEL_CATALOG } from '../levels/levels.tokens.js';
import type { IProgressRepository } from '../progress/application/progress-repository.js';
import { ProgressModule } from '../progress/progress.module.js';
import { PROGRESS_REPOSITORY } from '../progress/progress.tokens.js';
import type { IEconomySource } from './application/economy-source.js';
import { GetWalletUseCase } from './application/get-wallet.use-case.js';
import type { ILevelEntitlementReader } from './application/level-entitlement-reader.js';
import { RecordSpendsUseCase } from './application/record-spends.use-case.js';
import type { ISpendHistory } from './application/spend-history.js';
import type { ISpendSchemaChecker } from './application/spend-schema-checker.js';
import type { ISpendTransactionRunner } from './application/spend-transaction-runner.js';
import { WalletCalculator } from './application/wallet-calculator.js';
import { AjvSpendSchemaChecker } from './infrastructure/ajv-spend-schema-checker.js';
import { FileEconomySource } from './infrastructure/file-economy-source.js';
import { PrismaLevelEntitlementReader } from './infrastructure/prisma-level-entitlement-reader.js';
import { PrismaSpendHistory } from './infrastructure/prisma-spend-history.js';
import { PrismaSpendTransactionRunner } from './infrastructure/prisma-spend-transaction-runner.js';
import { WalletController } from './presentation/wallet.controller.js';
import {
  ECONOMY_SOURCE,
  GET_WALLET,
  LEVEL_ENTITLEMENT_READER,
  RECORD_SPENDS,
  SPEND_HISTORY,
  SPEND_SCHEMA_CHECKER,
  SPEND_TRANSACTION_RUNNER,
} from './wallet.tokens.js';

/** The copies of the app's economy and catalog (RN-ECO-11, RN-TND-02); the image keeps `prisma/` next to `dist/`. */
const SEED_DIR = resolve(import.meta.dirname, '../../../prisma/seed');

/**
 * Composition root of `wallet` (layer 4): the ports are wired to their adapters, and the use cases to the ports.
 * The honey reads the stored progress through the `IProgressRepository` that `progress` exports, and the published
 * levels through the `ILevelCatalog` that `levels` exports (ARQ-03-API §3).
 */
@Module({
  imports: [ProgressModule, LevelsModule],
  controllers: [WalletController],
  providers: [
    PrismaSpendHistory,
    { provide: SPEND_HISTORY, useExisting: PrismaSpendHistory },
    PrismaSpendTransactionRunner,
    { provide: SPEND_TRANSACTION_RUNNER, useExisting: PrismaSpendTransactionRunner },
    PrismaLevelEntitlementReader,
    { provide: LEVEL_ENTITLEMENT_READER, useExisting: PrismaLevelEntitlementReader },
    // The files and the schema are read and checked once, when the application starts
    {
      provide: ECONOMY_SOURCE,
      useFactory: () =>
        FileEconomySource.load({
          economy: resolve(SEED_DIR, 'economy/economy.json'),
          catalog: resolve(SEED_DIR, 'shop/catalog.json'),
        }),
    },
    { provide: SPEND_SCHEMA_CHECKER, useFactory: () => AjvSpendSchemaChecker.create() },
    {
      provide: WalletCalculator,
      inject: [PROGRESS_REPOSITORY, LEVEL_CATALOG, ECONOMY_SOURCE, LEVEL_ENTITLEMENT_READER],
      useFactory: (
        progress: IProgressRepository,
        levels: ILevelCatalog,
        economy: IEconomySource,
        entitlements: ILevelEntitlementReader,
      ) => new WalletCalculator(progress, levels, economy, entitlements),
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
