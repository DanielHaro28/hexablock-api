import type { IClock } from '../clock.js';
import type { IMetrics } from '../metrics.js';
import type { UseCase } from '../use-case.js';

/**
 * Decorator that measures how long a use case takes and reports a run that goes over its budget (D-42, D-247,
 * ARQ-03-API §4). A run that fails is measured too, since a slow failure costs the same. It sits between the
 * cache and `LoggingAspect`, so a cached answer is not measured. As in `LoggingAspect`, a measure that fails never
 * changes what the use case answers or throws.
 */
export class MetricsAspect<I, O> implements UseCase<I, O> {
  constructor(
    private readonly inner: UseCase<I, O>,
    private readonly metrics: IMetrics,
    private readonly clock: IClock,
    private readonly name: string,
    private readonly budgetMilliseconds: number,
  ) {}

  async execute(input: I): Promise<O> {
    const started = this.clock.now().getTime();
    try {
      return await this.inner.execute(input);
    } finally {
      this.safely(() => {
        const milliseconds = this.clock.now().getTime() - started;
        this.metrics.recordDuration(this.name, milliseconds);
        if (milliseconds > this.budgetMilliseconds) {
          this.metrics.reportOverBudget(this.name, milliseconds, this.budgetMilliseconds);
        }
      });
    }
  }

  /** Records a measure; one that fails (an outside adapter that throws) never replaces the answer or the error. */
  private safely(record: () => void): void {
    try {
      record();
    } catch {
      // Nothing to do: the answer matters more than its measure
    }
  }
}
