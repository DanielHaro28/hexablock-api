import { Logger, type LoggerService } from '@nestjs/common';
import type { ILogger, LogData } from '../application/logger.js';
import { RequestContext } from './request-context.js';

/**
 * Adapter of `ILogger` over the `Logger` of NestJS, the same one the access log uses. Each line ends with
 * `instance=<correlation id>`, as in the access log, so the lines of one request can be found together (D-248).
 * The data arrives already redacted by `LoggingAspect`.
 */
export class NestLogger implements ILogger {
  constructor(
    private readonly sink: LoggerService = new Logger('UseCase'),
    private readonly debugEnabled: () => boolean = () => Logger.isLevelEnabled('debug'),
  ) {}

  isDebugEnabled(): boolean {
    return this.debugEnabled();
  }

  debug(message: string, data?: LogData): void {
    this.sink.debug?.(this.line(message, data));
  }

  info(message: string, data?: LogData): void {
    this.sink.log(this.line(message, data));
  }

  warn(message: string, data?: LogData): void {
    this.sink.warn(this.line(message, data));
  }

  private line(message: string, data: LogData | undefined): string {
    return `${message}${NestLogger.fields(data)} instance=${RequestContext.correlationId() ?? '-'}`;
  }

  /** The data as JSON. It never throws: a line that cannot be written must not break the request. */
  private static fields(data: LogData | undefined): string {
    if (data === undefined) return '';
    try {
      return ` ${JSON.stringify(data)}`;
    } catch {
      return ' {"unprintable":true}';
    }
  }
}
