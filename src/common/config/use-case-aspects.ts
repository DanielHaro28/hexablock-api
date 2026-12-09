import { LoggingAspect, type LoggingOptions } from '../application/aspects/logging.aspect.js';
import { MetricsAspect } from '../application/aspects/metrics.aspect.js';
import type { IClock } from '../application/clock.js';
import type { ILogger } from '../application/logger.js';
import type { IMetrics } from '../application/metrics.js';
import type { UseCase } from '../application/use-case.js';

/**
 * Wraps the use cases with their aspects in the composition root (layer 4, D-42, ARQ-03-API §4), so every
 * `*.module.ts` builds the chains the same way and in the same order: Cache → Metrics → Logging → use case. The
 * controller receives a `UseCase<I, O>` and does not know there are aspects.
 */
export class UseCaseAspects {
  constructor(
    private readonly logger: ILogger,
    private readonly metrics: IMetrics,
    private readonly clock: IClock,
    /** The budget of `MetricsAspect` (D-247). */
    private readonly budgetMilliseconds: number,
  ) {}

  /** `useCase` logged as `name`: every use case goes through this (D-42). */
  logged<I, O>(name: string, useCase: UseCase<I, O>, options?: LoggingOptions): UseCase<I, O> {
    return new LoggingAspect(useCase, this.logger, this.clock, name, options);
  }

  /** `useCase` measured and logged as `name`: for the costly ones, `SyncProgress` and `GetLeaderboard`. */
  measured<I, O>(name: string, useCase: UseCase<I, O>): UseCase<I, O> {
    return new MetricsAspect(
      this.logged(name, useCase),
      this.metrics,
      this.clock,
      name,
      this.budgetMilliseconds,
    );
  }
}
