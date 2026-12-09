/** Port of the measures of the use cases (ARQ-03-API §4). Only `MetricsAspect` uses it (D-42). */
export interface IMetrics {
  /** One run of the use case `name` took `milliseconds`. */
  recordDuration(name: string, milliseconds: number): void;
  /** One run of the use case `name` took `milliseconds`, more than its budget (D-247). */
  reportOverBudget(name: string, milliseconds: number, budgetMilliseconds: number): void;
}

/** Injection token of the `IMetrics` of the application. */
export const METRICS = Symbol('METRICS');
