import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { USE_CASE_ASPECTS } from '../../common/config/aspects.module.js';
import type { UseCaseAspects } from '../../common/config/use-case-aspects.js';
import type { ILevelRepository } from './application/level-repository.js';
import type { ILevelSchemaChecker } from './application/level-schema-checker.js';
import { LevelValidator } from './application/level-validator.js';
import { PublishBundledLevelsUseCase } from './application/publish-bundled-levels.use-case.js';
import { AjvLevelSchemaChecker } from './infrastructure/ajv-level-schema-checker.js';
import { FileBundledLevelSource } from './infrastructure/file-bundled-level-source.js';
import { PrismaLevelRepository } from './infrastructure/prisma-level-repository.js';
import { PUBLISH_BUNDLED_LEVELS } from './levels.tokens.js';

/** The copy of the levels bundled in the app (D-61); the image keeps `prisma/` next to `dist/`. */
const BUNDLED_LEVELS_DIR = resolve(import.meta.dirname, '../../../prisma/seed/levels');

/**
 * Composition root of the seed of `levels` (layer 4, D-61): the same validator and Prisma repository as LVL-02,
 * wired apart from `LevelsModule` so the seed starts no controller and `LevelsModule` exports nothing more.
 */
@Module({
  providers: [
    PrismaLevelRepository,
    {
      provide: PUBLISH_BUNDLED_LEVELS,
      inject: [PrismaLevelRepository, USE_CASE_ASPECTS],
      useFactory: async (levels: ILevelRepository, aspects: UseCaseAspects) => {
        const schema: ILevelSchemaChecker = await AjvLevelSchemaChecker.create();
        return aspects.logged(
          'PublishBundledLevels',
          new PublishBundledLevelsUseCase(
            new FileBundledLevelSource(BUNDLED_LEVELS_DIR),
            new LevelValidator(schema),
            levels,
          ),
        );
      },
    },
  ],
  exports: [PUBLISH_BUNDLED_LEVELS],
})
export class LevelsSeedModule {}
