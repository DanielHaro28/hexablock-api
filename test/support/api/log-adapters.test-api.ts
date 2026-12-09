import { expect } from '@jest/globals';
import type { LoggerService } from '@nestjs/common';
import type { LogData } from '../../../src/common/application/logger.js';
import { LoggerMetrics } from '../../../src/common/infrastructure/logger-metrics.js';
import { NestLogger } from '../../../src/common/infrastructure/nest-logger.js';
import { RequestContext } from '../../../src/common/infrastructure/request-context.js';

type SinkLevel = 'debug' | 'log' | 'warn';

/** A Nest `LoggerService` that keeps the lines instead of printing them. */
class RecordingSink implements LoggerService {
  readonly lines: { level: SinkLevel; text: string }[] = [];

  log(text: string): void {
    this.lines.push({ level: 'log', text });
  }

  warn(text: string): void {
    this.lines.push({ level: 'warn', text });
  }

  debug(text: string): void {
    this.lines.push({ level: 'debug', text });
  }

  error(): void {
    throw new Error('the adapters of ILogger never write errors');
  }
}

/**
 * The adapters of the log of the use cases, `NestLogger` and `LoggerMetrics`, as a test sees them (D-231,
 * D-247, D-248): `given…` chooses whether there is a request being served, a single `when…` writes a line or a
 * measure, and `then…` reads the lines that reach the Nest logger.
 */
export class LogAdaptersTestApi {
  private readonly sink = new RecordingSink();
  private debugLevelOn = true;
  private readonly logger = new NestLogger(this.sink, () => this.debugLevelOn);
  private readonly metrics = new LoggerMetrics(this.logger);
  private correlationId: string | undefined;
  private debugAnswer: boolean | undefined;

  givenARequestWithTheId(correlationId: string): this {
    this.correlationId = correlationId;
    return this;
  }

  /** As in production, where the Nest logger leaves out the `debug` level. */
  givenTheNestLoggerLeavesOutDebug(): this {
    this.debugLevelOn = false;
    return this;
  }

  whenAskedWhetherDebugLinesAreWritten(): void {
    this.debugAnswer = this.logger.isDebugEnabled();
  }

  /** A use case logs data that JSON cannot print: an object that refers to itself. */
  whenAUseCaseLogsDataThatCannotBePrinted(message: string): void {
    const data: Record<string, unknown> = {};
    data.self = data;
    this.inRequest(() => this.logger.info(message, data));
  }

  whenAUseCaseLogs(level: 'debug' | 'info' | 'warn', message: string, data?: LogData): void {
    this.inRequest(() => this.logger[level](message, data));
  }

  whenARunIsMeasured(name: string, milliseconds: number): void {
    this.inRequest(() => this.metrics.recordDuration(name, milliseconds));
  }

  whenARunGoesOverBudget(name: string, milliseconds: number, budgetMilliseconds: number): void {
    this.inRequest(() => this.metrics.reportOverBudget(name, milliseconds, budgetMilliseconds));
  }

  thenTheAnswerAboutDebugIs(expected: boolean): void {
    expect(this.debugAnswer).toBe(expected);
  }

  thenTheLineIs(level: SinkLevel, text: string): void {
    expect(this.sink.lines).toEqual([{ level, text }]);
  }

  private inRequest(work: () => void): void {
    if (this.correlationId === undefined) work();
    else RequestContext.run(this.correlationId, work);
  }
}
