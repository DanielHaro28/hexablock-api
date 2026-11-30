import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { UseCase } from '../../../src/common/application/use-case.js';
import type { AppConfig } from '../../../src/common/config/app-config.js';
import type { PublishSummary } from '../../../src/modules/levels/application/publish-bundled-levels.use-case.js';
import { PUBLISH_BUNDLED_LEVELS } from '../../../src/modules/levels/levels.tokens.js';
import { PrismaService } from '../../../src/prisma/prisma.service.js';
import { SeedModule } from '../../../src/seed.module.js';
import { truncateAll } from '../../support/test-database.js';

/** What the container has when it runs `dist/seed.js`; the database is the test one. */
const SEED_ENV: Readonly<Record<string, string>> = {
  NODE_ENV: 'test',
  DATABASE_URL: process.env.DATABASE_URL ?? '',
  JWT_SECRET: 'a-test-secret-with-more-than-32-bytes-0123456789',
  PROBLEM_BASE_URI: 'https://hexablock-api.example/problems/',
};

const prisma = new PrismaService({ databaseUrl: process.env.DATABASE_URL ?? '' } as AppConfig);

describe('D-61 · SeedModule, the composition root of `dist/seed.js`', () => {
  let seed: TestingModule;

  beforeAll(async () => {
    Logger.overrideLogger(false);
    // The configuration reads process.env while the module is built; the environment is restored right after.
    const previous = Object.fromEntries(
      Object.keys(SEED_ENV).map((key) => [key, process.env[key]]),
    );
    Object.assign(process.env, SEED_ENV);
    try {
      seed = await Test.createTestingModule({ imports: [SeedModule] }).compile();
      await seed.init();
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  beforeEach(async () => {
    await truncateAll(prisma);
  });

  afterAll(async () => {
    await seed.close();
    await prisma.$disconnect();
  });

  it('should_publish_the_bundled_levels_when_the_seed_runs_with_its_real_wiring', async () => {
    // Arrange
    const publish = seed.get<UseCase<void, PublishSummary>>(PUBLISH_BUNDLED_LEVELS);

    // Act
    const summary = await publish.execute();

    // Assert: the injection and the folder of the copy are the ones the image uses
    expect(summary).toEqual({ created: 25, updated: 0, unchanged: 0 });
    expect(await prisma.level.count()).toBe(25);
  });
});
