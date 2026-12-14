import { expect } from '@jest/globals';
import type { UseCase } from '../../../src/common/application/use-case.js';
import { type FieldError, InvalidLevelError } from '../../../src/common/domain/domain-error.js';
import type { PublishSummary } from '../../../src/modules/levels/application/publish-bundled-levels.use-case.js';
import {
  SeedConsoleAdapter,
  type SeedConsoleOutput,
} from '../../../src/modules/levels/presentation/seed-console.adapter.js';

class RecordingConsoleOutput implements SeedConsoleOutput {
  readonly logs: string[] = [];
  readonly errors: string[] = [];

  log(message: string): void {
    this.logs.push(message);
  }

  error(message: string): void {
    this.errors.push(message);
  }
}

/**
 * Testing API for `SeedConsoleAdapter` (D-231, ESTRATEGIA-PRUEBAS §5.1).
 */
export class SeedConsoleTestApi {
  private readonly output = new RecordingConsoleOutput();
  private calls = 0;
  private outcome: () => Promise<PublishSummary> = async () => ({
    created: 0,
    updated: 0,
    unchanged: 0,
  });
  private thrown: unknown;

  givenThePublishReturns(summary: PublishSummary): this {
    this.outcome = async () => summary;
    return this;
  }

  givenThePublishFailsWithInvalidLevels(errors: readonly FieldError[]): this {
    this.outcome = async () => {
      throw new InvalidLevelError(errors);
    };
    return this;
  }

  async whenTheSeedRuns(): Promise<void> {
    const publish: UseCase<void, PublishSummary> = {
      execute: async () => {
        this.calls += 1;
        return this.outcome();
      },
    };
    try {
      await new SeedConsoleAdapter(publish, this.output).run();
    } catch (error) {
      this.thrown = error;
    }
  }

  thenTheUseCaseRanOnce(): void {
    expect(this.thrown).toBeUndefined();
    expect(this.calls).toBe(1);
  }

  thenTheLoggedSummaryIs(...messages: readonly string[]): void {
    expect(this.output.logs).toEqual(messages);
  }

  thenItFailsWithInvalidLevel(): void {
    expect(this.thrown).toBeInstanceOf(InvalidLevelError);
  }

  thenTheLoggedErrorsAre(...messages: readonly string[]): void {
    expect(this.output.errors).toEqual(messages);
  }
}
