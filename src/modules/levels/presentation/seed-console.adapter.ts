import { Logger } from '@nestjs/common';
import type { UseCase } from '../../../common/application/use-case.js';
import { InvalidLevelError } from '../../../common/domain/domain-error.js';
import type { PublishSummary } from '../application/publish-bundled-levels.use-case.js';

/** Console output sink for `SeedConsoleAdapter`. */
export interface SeedConsoleOutput {
  log(message: string): void;
  error(message: string): void;
}

/**
 * Console driving adapter for the level seed (layer 3, D-61): invokes the decorated `PublishBundledLevels`
 * use case and presents either the summary or the `InvalidLevelError` problems with their pointer and code.
 */
export class SeedConsoleAdapter {
  constructor(
    private readonly publish: UseCase<void, PublishSummary>,
    private readonly output: SeedConsoleOutput = new Logger('Seed'),
  ) {}

  async run(): Promise<void> {
    try {
      const { created, updated, unchanged } = await this.publish.execute();
      this.output.log(
        `Bundled levels: ${created} created, ${updated} updated, ${unchanged} unchanged`,
      );
    } catch (error: unknown) {
      // The pointers name the file and the field of each problem; they carry no data of users or secrets.
      if (error instanceof InvalidLevelError) {
        for (const { pointer, code } of error.errors) this.output.error(`${code} at ${pointer}`);
      }
      this.output.error(error instanceof Error ? error.message : 'Seed failed');
      throw error;
    }
  }
}
