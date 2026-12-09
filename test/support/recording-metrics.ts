import type { IMetrics } from '../../src/common/application/metrics.js';

export interface Duration {
  readonly name: string;
  readonly milliseconds: number;
}

export interface OverBudget extends Duration {
  readonly budgetMilliseconds: number;
}

/** A spy of `IMetrics` (D-56, ESTRATEGIA-PRUEBAS §4): it keeps every measure and every run over budget. */
export class RecordingMetrics implements IMetrics {
  readonly durations: Duration[] = [];
  readonly overBudget: OverBudget[] = [];

  recordDuration(name: string, milliseconds: number): void {
    this.durations.push({ name, milliseconds });
  }

  reportOverBudget(name: string, milliseconds: number, budgetMilliseconds: number): void {
    this.overBudget.push({ name, milliseconds, budgetMilliseconds });
  }
}
