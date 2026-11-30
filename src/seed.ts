import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { UseCase } from './common/application/use-case.js';
import { InvalidLevelError } from './common/domain/domain-error.js';
import type { PublishSummary } from './modules/levels/application/publish-bundled-levels.use-case.js';
import { PUBLISH_BUNDLED_LEVELS } from './modules/levels/levels.tokens.js';
import { SeedModule } from './seed.module.js';

const logger = new Logger('Seed');

/**
 * Entry point of the seed (layer 4, D-61): publishes the levels bundled in the app. The container runs it after
 * `prisma migrate deploy` and before the API, so a bad copy stops the deploy instead of starting an API that
 * rejects the results of those levels.
 */
async function seed(): Promise<void> {
  const context = await NestFactory.createApplicationContext(SeedModule, {
    abortOnError: false,
    logger: ['error', 'warn', 'log'],
  });
  try {
    const publish = context.get<UseCase<void, PublishSummary>>(PUBLISH_BUNDLED_LEVELS);
    const { created, updated, unchanged } = await publish.execute();
    logger.log(`Bundled levels: ${created} created, ${updated} updated, ${unchanged} unchanged`);
  } finally {
    await context.close();
  }
}

seed().catch((error: unknown) => {
  // The pointers name the file and the field of each problem; they carry no data of users or secrets.
  if (error instanceof InvalidLevelError) {
    for (const { pointer, code } of error.errors) logger.error(`${code} at ${pointer}`);
  }
  logger.error(error instanceof Error ? error.message : 'Seed failed');
  process.exit(1);
});
