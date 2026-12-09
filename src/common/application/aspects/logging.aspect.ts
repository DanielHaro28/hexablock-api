import type { IClock } from '../clock.js';
import type { ILogger } from '../logger.js';
import type { UseCase } from '../use-case.js';
import { Redactor } from './redactor.js';

export interface LoggingOptions {
  /**
   * Whether the start line carries the input, redacted. Default `true`. The use cases of `/v1/auth/*` set it to
   * `false`: SEC-WEB-06 forbids logging the body of those routes, even redacted.
   */
  readonly logInput?: boolean;
}

/**
 * Decorator that logs every run of a use case (D-42, ARQ-03-API §4, SEC-WEB-06):
 *
 * - `<name> started` (debug), with the input redacted by {@link Redactor} when debug lines are written;
 * - `<name> finished` (info), with the milliseconds it took;
 * - `<name> failed` (warn), with the milliseconds and the name of the error, never its message, which may carry
 *   data. The error is thrown again, so the global exception filter still turns it into the HTTP answer.
 *
 * The logger adds the correlation id of the request (D-248). It is the aspect closest to the use case
 * (Cache → Metrics → Logging → use case), so a cached answer is not logged and the time to log is not measured.
 */
export class LoggingAspect<I, O> implements UseCase<I, O> {
  private static readonly redactor = new Redactor();

  constructor(
    private readonly inner: UseCase<I, O>,
    private readonly logger: ILogger,
    private readonly clock: IClock,
    private readonly name: string,
    private readonly options: LoggingOptions = {},
  ) {}

  async execute(input: I): Promise<O> {
    // The input is redacted only when the line will be written: not in production (SEC-API-04)
    const withInput = this.options.logInput !== false && this.logger.isDebugEnabled();
    this.safely(() =>
      this.logger.debug(
        `${this.name} started`,
        withInput ? { input: LoggingAspect.redactor.redact(input) } : undefined,
      ),
    );
    const started = this.clock.now().getTime();
    let output: O;
    try {
      output = await this.inner.execute(input);
    } catch (error) {
      this.safely(() =>
        this.logger.warn(`${this.name} failed`, {
          ms: this.clock.now().getTime() - started,
          error: error instanceof Error ? error.name : typeof error,
        }),
      );
      throw error;
    }
    this.safely(() =>
      this.logger.info(`${this.name} finished`, { ms: this.clock.now().getTime() - started }),
    );
    return output;
  }

  /** Writes a line; a log that fails never changes what the use case answers or throws. */
  private safely(write: () => void): void {
    try {
      write();
    } catch {
      // Nothing to do: the answer matters more than its log line
    }
  }
}
