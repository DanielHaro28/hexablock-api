import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from './common/config/config.module.js';
import type { ILevelRepository } from './modules/levels/application/level-repository.js';
import type { ILevelSchemaChecker } from './modules/levels/application/level-schema-checker.js';
import { LevelValidator } from './modules/levels/application/level-validator.js';
import { PublishBundledLevelsUseCase } from './modules/levels/application/publish-bundled-levels.use-case.js';
import { FileBundledLevelSource } from './modules/levels/infrastructure/file-bundled-level-source.js';
import { LevelsModule } from './modules/levels/levels.module.js';
import {
  LEVEL_REPOSITORY,
  LEVEL_SCHEMA_CHECKER,
  PUBLISH_BUNDLED_LEVELS,
} from './modules/levels/levels.tokens.js';
import { PrismaModule } from './prisma/prisma.module.js';

/** The copy of the levels bundled in the app (D-61); the image keeps it next to `dist/`. */
const BUNDLED_LEVELS_DIR = resolve(import.meta.dirname, '../prisma/seed/levels');

/**
 * Composition root of the seed (layer 4): only the configuration, the database and `levels`, without the HTTP
 * pipeline. The use case gets the same validator and repository as LVL-02.
 */
@Module({
  imports: [ConfigModule, PrismaModule, LevelsModule],
  providers: [
    {
      provide: PUBLISH_BUNDLED_LEVELS,
      inject: [LEVEL_SCHEMA_CHECKER, LEVEL_REPOSITORY],
      useFactory: (schema: ILevelSchemaChecker, levels: ILevelRepository) =>
        new PublishBundledLevelsUseCase(
          new FileBundledLevelSource(BUNDLED_LEVELS_DIR),
          new LevelValidator(schema),
          levels,
        ),
    },
  ],
})
export class SeedModule {}
