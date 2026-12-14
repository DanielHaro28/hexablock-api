import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { SeedConsoleAdapter } from './modules/levels/presentation/seed-console.adapter.js';
import { SeedModule } from './seed.module.js';

/**
 * Entry point of the seed (layer 4, D-61): manages the NestJS application context lifecycle and delegates
 * execution and reporting to `SeedConsoleAdapter` (layer 3).
 */
async function seed(): Promise<void> {
  const context = await NestFactory.createApplicationContext(SeedModule, {
    abortOnError: false,
    logger: ['error', 'warn', 'log'],
  });
  try {
    await context.get(SeedConsoleAdapter).run();
  } finally {
    await context.close();
  }
}

seed().catch(() => {
  process.exit(1);
});
