import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { AppConfig } from '../../../src/common/config/app-config.js';
import { LevelValidator } from '../../../src/modules/levels/application/level-validator.js';
import { PublishBundledLevelsUseCase } from '../../../src/modules/levels/application/publish-bundled-levels.use-case.js';
import { AjvLevelSchemaChecker } from '../../../src/modules/levels/infrastructure/ajv-level-schema-checker.js';
import { FileBundledLevelSource } from '../../../src/modules/levels/infrastructure/file-bundled-level-source.js';
import { PrismaLevelCatalog } from '../../../src/modules/levels/infrastructure/prisma-level-catalog.js';
import { PrismaLevelRepository } from '../../../src/modules/levels/infrastructure/prisma-level-repository.js';
import { PrismaService } from '../../../src/prisma/prisma.service.js';
import { truncateAll } from '../../support/test-database.js';

const prisma = new PrismaService({ databaseUrl: process.env.DATABASE_URL ?? '' } as AppConfig);
const BUNDLED = resolve(import.meta.dirname, '../../../prisma/seed/levels');

describe('D-61 · publishing the bundled levels (PostgreSQL)', () => {
  let publish: PublishBundledLevelsUseCase;

  beforeAll(async () => {
    publish = new PublishBundledLevelsUseCase(
      new FileBundledLevelSource(BUNDLED),
      new LevelValidator(await AjvLevelSchemaChecker.create()),
      new PrismaLevelRepository(prisma),
    );
  });

  beforeEach(async () => {
    await truncateAll(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should_publish_the_25_levels_when_the_database_has_none', async () => {
    // Act
    const summary = await publish.execute();

    // Assert
    expect(summary).toEqual({ created: 25, updated: 0, unchanged: 0 });
    expect(await prisma.level.count()).toBe(25);
  });

  it('should_let_the_sync_find_a_bundled_level_when_they_are_published (RN-COM-108)', async () => {
    // Arrange
    await publish.execute();

    // Act
    const found = await new PrismaLevelCatalog(prisma).findByIds(['fit-hex-001', 'sort-any-001']);

    // Assert
    expect([...found.keys()].sort()).toEqual(['fit-hex-001', 'sort-any-001']);
  });

  it('should_change_nothing_when_it_runs_again', async () => {
    // Arrange
    await publish.execute();
    const before = await prisma.level.findMany({ orderBy: { id: 'asc' } });

    // Act
    const summary = await publish.execute();

    // Assert: not even the place in the download order (`change_seq`) moves
    expect(summary).toEqual({ created: 0, updated: 0, unchanged: 25 });
    expect(await prisma.level.findMany({ orderBy: { id: 'asc' } })).toEqual(before);
  });

  it('should_keep_a_newer_version_when_an_administrator_already_published_it (RN-COM-72)', async () => {
    // Arrange
    await publish.execute();
    await prisma.level.update({ where: { id: 'fit-hex-001' }, data: { version: 5 } });

    // Act
    const summary = await publish.execute();

    // Assert
    expect(summary).toEqual({ created: 0, updated: 0, unchanged: 25 });
    expect((await prisma.level.findUnique({ where: { id: 'fit-hex-001' } }))?.version).toBe(5);
  });
});
