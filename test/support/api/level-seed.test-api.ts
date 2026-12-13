import { resolve } from 'node:path';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { expect } from '@jest/globals';
import type { UseCase } from '../../../src/common/application/use-case.js';
import {
  type PublishSummary,
  PublishBundledLevelsUseCase,
} from '../../../src/modules/levels/application/publish-bundled-levels.use-case.js';
import { FileBundledLevelSource } from '../../../src/modules/levels/infrastructure/file-bundled-level-source.js';
import { PrismaLevelCatalog } from '../../../src/modules/levels/infrastructure/prisma-level-catalog.js';
import { PrismaLevelRepository } from '../../../src/modules/levels/infrastructure/prisma-level-repository.js';
import { PUBLISH_BUNDLED_LEVELS } from '../../../src/modules/levels/levels.tokens.js';
import type { Level } from '../../../src/prisma/generated/client.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { SeedModule } from '../../../src/seed.module.js';
import { TEST_JWT_SECRET } from '../test-jwt.js';
import { IntegrationDatabase } from './integration-database.js';
import { levelValidator } from './level-validation.test-api.js';

/** The copy of the levels bundled in the app (`prisma/seed/levels`), the one the image publishes. */
const BUNDLED = resolve(import.meta.dirname, '../../../prisma/seed/levels');

/** What the container has when it runs `dist/seed.js`; the database is the test one. */
const SEED_ENV: Readonly<Record<string, string>> = {
  NODE_ENV: 'test',
  DATABASE_URL: process.env.DATABASE_URL ?? '',
  JWT_SECRET: TEST_JWT_SECRET,
  PROBLEM_BASE_URI: 'https://hexablock-api.example/problems/',
};

/**
 * The publication of the bundled levels in PostgreSQL, as a test sees it (D-61, D-231, ESTRATEGIA-PRUEBAS §5.1).
 *
 * `start()` empties the database and builds `PublishBundledLevelsUseCase` over the real copy and
 * `PrismaLevelRepository`; `startWithTheSeedModule()` takes it from `SeedModule`, the composition root of
 * `dist/seed.js`. `given…` runs earlier publications or changes a stored level, and returns this API so the calls
 * chain; a single `when…` publishes or asks the catalog; `then…` checks the summary and the rows.
 */
export class LevelSeedTestApi {
  private static seed: TestingModule | undefined;
  private readonly arrangements: (() => Promise<void>)[] = [];
  private summary: PublishSummary | undefined;
  private before: Level[] = [];
  private found: readonly string[] = [];

  private constructor(
    private readonly prisma: PrismaService,
    private readonly publish: UseCase<void, PublishSummary>,
  ) {}

  /** A new API over an empty database, with the use case built by hand over the real copy. */
  static async start(): Promise<LevelSeedTestApi> {
    const prisma = await IntegrationDatabase.empty();
    const publish = new PublishBundledLevelsUseCase(
      new FileBundledLevelSource(BUNDLED),
      await levelValidator(),
      new PrismaLevelRepository(prisma),
    );
    return new LevelSeedTestApi(prisma, publish);
  }

  /** A new API over an empty database, with the use case the seed module injects. */
  static async startWithTheSeedModule(): Promise<LevelSeedTestApi> {
    const prisma = await IntegrationDatabase.empty();
    LevelSeedTestApi.seed ??= await LevelSeedTestApi.compileTheSeedModule();
    return new LevelSeedTestApi(
      prisma,
      LevelSeedTestApi.seed.get<UseCase<void, PublishSummary>>(PUBLISH_BUNDLED_LEVELS),
    );
  }

  static async close(): Promise<void> {
    await LevelSeedTestApi.seed?.close();
    LevelSeedTestApi.seed = undefined;
    await IntegrationDatabase.close();
  }

  /** An earlier start of the API already published the copy. */
  givenTheBundledLevelsWerePublished(): this {
    this.arrangements.push(async () => {
      await this.publish.execute();
    });
    return this;
  }

  /** An administrator published a newer version of the level; only the stored version changes. */
  givenAnAdministratorPublishedTheVersion(id: string, version: number): this {
    this.arrangements.push(async () => {
      await this.prisma.level.update({ where: { id }, data: { version } });
    });
    return this;
  }

  /** The stored levels are read first, to compare them with what the publication leaves. */
  async whenTheBundledLevelsArePublished(): Promise<void> {
    await this.arrange();
    this.before = await this.storedLevels();
    this.summary = await this.publish.execute();
  }

  /** The catalog the sync uses (`PrismaLevelCatalog`) is asked for these ids (RN-COM-108). */
  async whenTheCatalogIsAskedFor(...ids: readonly string[]): Promise<void> {
    await this.arrange();
    this.found = [...(await new PrismaLevelCatalog(this.prisma).findByIds(ids)).keys()];
  }

  thenTheSummaryIs(summary: PublishSummary): void {
    expect(this.summary).toEqual(summary);
  }

  async thenTheNumberOfStoredLevelsIs(count: number): Promise<void> {
    expect(await this.prisma.level.count()).toBe(count);
  }

  /** Every row is the one before the publication: not even the place in the download order moves. */
  async thenTheStoredLevelsDidNotChange(): Promise<void> {
    expect(await this.storedLevels()).toEqual(this.before);
  }

  async thenTheStoredVersionOf(id: string, version: number): Promise<void> {
    expect((await this.prisma.level.findUnique({ where: { id } }))?.version).toBe(version);
  }

  /** The catalog found these ids, in any order. */
  thenTheCatalogFound(...ids: readonly string[]): void {
    expect([...this.found].sort()).toEqual(ids);
  }

  private storedLevels(): Promise<Level[]> {
    return this.prisma.level.findMany({ orderBy: { id: 'asc' } });
  }

  private async arrange(): Promise<void> {
    for (const arrangement of this.arrangements.splice(0)) await arrangement();
  }

  /** The configuration reads process.env while the module is built; the environment is restored right after. */
  private static async compileTheSeedModule(): Promise<TestingModule> {
    Logger.overrideLogger(false);
    const previous = Object.fromEntries(
      Object.keys(SEED_ENV).map((key) => [key, process.env[key]]),
    );
    Object.assign(process.env, SEED_ENV);
    try {
      const seed = await Test.createTestingModule({ imports: [SeedModule] }).compile();
      await seed.init();
      return seed;
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  }
}
