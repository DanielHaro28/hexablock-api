import { Module } from '@nestjs/common';
import { USE_CASE_ASPECTS } from '../../common/config/aspects.module.js';
import type { UseCaseAspects } from '../../common/config/use-case-aspects.js';
import { CLOCK, type IClock } from '../../common/application/clock.js';
import type { ILevelCatalog } from '../levels/application/level-catalog.js';
import { LEVEL_CATALOG } from '../levels/levels.tokens.js';
import { LevelsModule } from '../levels/levels.module.js';
import { GetProgressUseCase } from './application/get-progress.use-case.js';
import type { IProgressRepository } from './application/progress-repository.js';
import type { IProgressSchemaChecker } from './application/progress-schema-checker.js';
import { SyncProgressUseCase } from './application/sync-progress.use-case.js';
import type { ITransactionRunner } from './application/transaction-runner.js';
import { DEFAULT_SCORE_CAPS, PlausibilityPolicy } from './domain/plausibility-policy.js';
import { AjvProgressSchemaChecker } from './infrastructure/ajv-progress-schema-checker.js';
import { PrismaProgressRepository } from './infrastructure/prisma-progress-repository.js';
import { PrismaTransactionRunner } from './infrastructure/prisma-transaction-runner.js';
import { ProgressController } from './presentation/progress.controller.js';
import {
  GET_PROGRESS,
  PROGRESS_REPOSITORY,
  PROGRESS_SCHEMA_CHECKER,
  SYNC_PROGRESS,
  TRANSACTION_RUNNER,
} from './progress.tokens.js';

/**
 * Composition root of `progress` (layer 4): the ports are wired to their adapters, and the use cases to the ports.
 * The sync reads the published levels through the `ILevelCatalog` that `levels` exports. The stored progress is
 * exported, read only, for the honey of `wallet` (ARQ-03-API §3).
 */
@Module({
  imports: [LevelsModule],
  controllers: [ProgressController],
  providers: [
    PrismaProgressRepository,
    { provide: PROGRESS_REPOSITORY, useExisting: PrismaProgressRepository },
    {
      provide: GET_PROGRESS,
      inject: [PROGRESS_REPOSITORY, USE_CASE_ASPECTS],
      useFactory: (progress: IProgressRepository, aspects: UseCaseAspects) =>
        aspects.logged('GetProgress', new GetProgressUseCase(progress)),
    },
    // The schema is read and compiled once, when the application starts
    { provide: PROGRESS_SCHEMA_CHECKER, useFactory: () => AjvProgressSchemaChecker.create() },
    PrismaTransactionRunner,
    { provide: TRANSACTION_RUNNER, useExisting: PrismaTransactionRunner },
    {
      provide: SYNC_PROGRESS,
      inject: [PROGRESS_SCHEMA_CHECKER, LEVEL_CATALOG, TRANSACTION_RUNNER, CLOCK, USE_CASE_ASPECTS],
      useFactory: (
        schema: IProgressSchemaChecker,
        catalog: ILevelCatalog,
        transactions: ITransactionRunner,
        clock: IClock,
        aspects: UseCaseAspects,
      ) =>
        aspects.measured(
          'SyncProgress',
          new SyncProgressUseCase(
            schema,
            new PlausibilityPolicy(DEFAULT_SCORE_CAPS),
            catalog,
            transactions,
            clock,
          ),
        ),
    },
  ],
  exports: [PROGRESS_REPOSITORY],
})
export class ProgressModule {}
