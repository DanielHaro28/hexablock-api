import type { ILogger } from '../application/logger.js';
import type { IMetrics } from '../application/metrics.js';

/**
 * Adapter of `IMetrics` that writes the measures to the log: the API has no metrics server, and the log of EC2
 * is where an over-budget run can be seen (D-247). A duration is a debug line; a run over budget, a warning.
 */
export class LoggerMetrics implements IMetrics {
  constructor(private readonly logger: ILogger) {}

  recordDuration(name: string, milliseconds: number): void {
    this.logger.debug(`${name} took`, { ms: milliseconds });
  }

  reportOverBudget(name: string, milliseconds: number, budgetMilliseconds: number): void {
    this.logger.warn(`${name} over budget`, { ms: milliseconds, budgetMs: budgetMilliseconds });
  }
}
