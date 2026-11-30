import { Module } from '@nestjs/common';
import type { ILevelRepository } from './application/level-repository.js';
import type { ILevelSchemaChecker } from './application/level-schema-checker.js';
import { LevelValidator } from './application/level-validator.js';
import { ListLevelsUseCase } from './application/list-levels.use-case.js';
import { UpsertLevelUseCase } from './application/upsert-level.use-case.js';
import { AjvLevelSchemaChecker } from './infrastructure/ajv-level-schema-checker.js';
import { PrismaLevelCatalog } from './infrastructure/prisma-level-catalog.js';
import { PrismaLevelRepository } from './infrastructure/prisma-level-repository.js';
import {
  LEVEL_CATALOG,
  LEVEL_REPOSITORY,
  LEVEL_SCHEMA_CHECKER,
  LIST_LEVELS,
  UPSERT_LEVEL,
} from './levels.tokens.js';
import { LevelsController } from './presentation/levels.controller.js';

/**
 * Composition root of `levels` (layer 4): the ports are wired to their Prisma adapters, and the use cases to the
 * ports. The catalog is exported for the sync of `progress`, which only sees its port; the repository and the schema
 * checker, for the seed of the bundled levels (D-61).
 */
@Module({
  controllers: [LevelsController],
  providers: [
    PrismaLevelRepository,
    { provide: LEVEL_REPOSITORY, useExisting: PrismaLevelRepository },
    // The read of the published levels that the sync of `progress` needs (RN-COM-108)
    PrismaLevelCatalog,
    { provide: LEVEL_CATALOG, useExisting: PrismaLevelCatalog },
    {
      provide: LIST_LEVELS,
      inject: [LEVEL_REPOSITORY],
      useFactory: (levels: ILevelRepository) => new ListLevelsUseCase(levels),
    },
    // The schema is read and compiled once, when the application starts
    { provide: LEVEL_SCHEMA_CHECKER, useFactory: () => AjvLevelSchemaChecker.create() },
    {
      provide: UPSERT_LEVEL,
      inject: [LEVEL_SCHEMA_CHECKER, LEVEL_REPOSITORY],
      useFactory: (schema: ILevelSchemaChecker, levels: ILevelRepository) =>
        new UpsertLevelUseCase(new LevelValidator(schema), levels),
    },
  ],
  exports: [LEVEL_REPOSITORY, LEVEL_CATALOG, LEVEL_SCHEMA_CHECKER],
})
export class LevelsModule {}
