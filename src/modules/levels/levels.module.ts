import { Module } from '@nestjs/common';
import { USE_CASE_ASPECTS } from '../../common/config/aspects.module.js';
import type { UseCaseAspects } from '../../common/config/use-case-aspects.js';
import type { ILevelCursorCodec } from './application/level-cursor-codec.js';
import type { ILevelRepository } from './application/level-repository.js';
import type { ILevelSchemaChecker } from './application/level-schema-checker.js';
import { LevelValidator } from './application/level-validator.js';
import { ListLevelsUseCase } from './application/list-levels.use-case.js';
import { UpsertLevelUseCase } from './application/upsert-level.use-case.js';
import { LevelVariantRegistry } from './domain/level-variant-registry.js';
import { AjvLevelSchemaChecker } from './infrastructure/ajv-level-schema-checker.js';
import { Base64LevelCursorCodec } from './infrastructure/base64-level-cursor-codec.js';
import { PrismaLevelCatalog } from './infrastructure/prisma-level-catalog.js';
import { PrismaLevelRepository } from './infrastructure/prisma-level-repository.js';
import {
  LEVEL_CATALOG,
  LEVEL_CURSOR_CODEC,
  LEVEL_REPOSITORY,
  LEVEL_SCHEMA_CHECKER,
  LEVEL_VARIANTS,
  LIST_LEVELS,
  UPSERT_LEVEL,
} from './levels.tokens.js';
import { LevelsController } from './presentation/levels.controller.js';

/**
 * Composition root of `levels` (layer 4): the ports are wired to their Prisma adapters, and the use cases to the
 * ports. The catalog is exported for the sync of `progress` and the honey of `wallet`, which only see its port. What
 * differs between variants is the `LevelVariantRegistry` (api #93): it is built once, and both use cases share it.
 */
@Module({
  controllers: [LevelsController],
  providers: [
    PrismaLevelRepository,
    { provide: LEVEL_REPOSITORY, useExisting: PrismaLevelRepository },
    // The read of the published levels that the sync of `progress` (RN-COM-108) and `wallet` (D-274) need
    PrismaLevelCatalog,
    { provide: LEVEL_CATALOG, useExisting: PrismaLevelCatalog },
    { provide: LEVEL_VARIANTS, useFactory: () => LevelVariantRegistry.ofTheSuite() },
    { provide: LEVEL_CURSOR_CODEC, useClass: Base64LevelCursorCodec },
    {
      provide: LIST_LEVELS,
      inject: [LEVEL_REPOSITORY, LEVEL_VARIANTS, LEVEL_CURSOR_CODEC, USE_CASE_ASPECTS],
      useFactory: (
        levels: ILevelRepository,
        variants: LevelVariantRegistry,
        cursors: ILevelCursorCodec,
        aspects: UseCaseAspects,
      ) => aspects.logged('ListLevels', new ListLevelsUseCase(levels, variants, cursors)),
    },
    // The schema is read and compiled once, when the application starts
    { provide: LEVEL_SCHEMA_CHECKER, useFactory: () => AjvLevelSchemaChecker.create() },
    {
      provide: UPSERT_LEVEL,
      inject: [LEVEL_SCHEMA_CHECKER, LEVEL_VARIANTS, LEVEL_REPOSITORY, USE_CASE_ASPECTS],
      useFactory: (
        schema: ILevelSchemaChecker,
        variants: LevelVariantRegistry,
        levels: ILevelRepository,
        aspects: UseCaseAspects,
      ) =>
        aspects.logged(
          'UpsertLevel',
          new UpsertLevelUseCase(new LevelValidator(schema, variants), levels),
        ),
    },
  ],
  exports: [LEVEL_REPOSITORY, LEVEL_CATALOG],
})
export class LevelsModule {}
