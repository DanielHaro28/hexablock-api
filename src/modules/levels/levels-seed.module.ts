import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import type { UseCase } from '../../common/application/use-case.js';
import { USE_CASE_ASPECTS } from '../../common/config/aspects.module.js';
import type { UseCaseAspects } from '../../common/config/use-case-aspects.js';
import type { ILevelRepository } from './application/level-repository.js';
import type { ILevelSchemaChecker } from './application/level-schema-checker.js';
import { LevelValidator } from './application/level-validator.js';
import {
  PublishBundledLevelsUseCase,
  type PublishSummary,
} from './application/publish-bundled-levels.use-case.js';
import { LevelVariantRegistry } from './domain/level-variant-registry.js';
import { AjvLevelSchemaChecker } from './infrastructure/ajv-level-schema-checker.js';
import { FileBundledLevelSource } from './infrastructure/file-bundled-level-source.js';
import { PrismaLevelRepository } from './infrastructure/prisma-level-repository.js';
import { LEVEL_VARIANTS, PUBLISH_BUNDLED_LEVELS } from './levels.tokens.js';
import { SeedConsoleAdapter } from './presentation/seed-console.adapter.js';

/** The copy of the levels bundled in the app (D-61); the image keeps `prisma/` next to `dist/`. */
const BUNDLED_LEVELS_DIR = resolve(import.meta.dirname, '../../../prisma/seed/levels');

/**
 * Composition root of the seed of `levels` (layer 4, D-61): the same validator and Prisma repository as LVL-02,
 * wired apart from `LevelsModule` so the seed starts no controller and `LevelsModule` exports nothing more. The
 * validator checks the structure with the same `LevelVariantRegistry` as LVL-02 (api #93).
 */
@Module({
  providers: [
    PrismaLevelRepository,
    { provide: LEVEL_VARIANTS, useFactory: () => LevelVariantRegistry.ofTheSuite() },
    {
      provide: PUBLISH_BUNDLED_LEVELS,
      inject: [PrismaLevelRepository, LEVEL_VARIANTS, USE_CASE_ASPECTS],
      useFactory: async (
        levels: ILevelRepository,
        variants: LevelVariantRegistry,
        aspects: UseCaseAspects,
      ) => {
        const schema: ILevelSchemaChecker = await AjvLevelSchemaChecker.create();
        return aspects.logged(
          'PublishBundledLevels',
          new PublishBundledLevelsUseCase(
            new FileBundledLevelSource(BUNDLED_LEVELS_DIR),
            new LevelValidator(schema, variants),
            levels,
          ),
        );
      },
    },
    {
      provide: SeedConsoleAdapter,
      inject: [PUBLISH_BUNDLED_LEVELS],
      useFactory: (publish: UseCase<void, PublishSummary>) => new SeedConsoleAdapter(publish),
    },
  ],
  exports: [PUBLISH_BUNDLED_LEVELS, SeedConsoleAdapter],
})
export class LevelsSeedModule {}
