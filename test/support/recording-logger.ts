import type { ILogger, LogData } from '../../src/common/application/logger.js';

export type LogLevel = 'debug' | 'info' | 'warn';

export interface LogLine {
  readonly level: LogLevel;
  readonly message: string;
  readonly data?: LogData;
}

/** A spy of `ILogger` (D-56, ESTRATEGIA-PRUEBAS §4): it keeps every line, so a test can read the log. */
export class RecordingLogger implements ILogger {
  readonly lines: LogLine[] = [];

  debug(message: string, data?: LogData): void {
    this.lines.push({ level: 'debug', message, data });
  }

  info(message: string, data?: LogData): void {
    this.lines.push({ level: 'info', message, data });
  }

  warn(message: string, data?: LogData): void {
    this.lines.push({ level: 'warn', message, data });
  }

  /** Everything logged, as one text, to check that a secret appears nowhere. */
  text(): string {
    return this.lines
      .map((line) => `${line.message} ${JSON.stringify(line.data ?? {})}`)
      .join('\n');
  }
}
