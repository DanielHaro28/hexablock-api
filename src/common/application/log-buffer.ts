/** Severity levels recorded in the recent-logs buffer. */
export type LogEntryLevel = 'error' | 'warn' | 'log' | 'debug';

/** Single log entry exposed to the read-only admin logs viewer. */
export interface LogEntry {
  readonly id: number;
  readonly timestamp: string;
  readonly level: LogEntryLevel;
  readonly source: string;
  readonly message: string;
  readonly correlationId: string | null;
}

/** Input when appending a new entry to the buffer. */
export interface NewLogEntry {
  readonly level: LogEntryLevel;
  readonly source: string;
  readonly message: string;
  readonly correlationId: string | null;
  readonly timestamp?: string;
}

/** Query filters for reading recent buffered logs. */
export interface LogBufferQuery {
  readonly level?: LogEntryLevel;
  readonly correlationId?: string;
  readonly q?: string;
  readonly limit?: number;
}

/** Read-only snapshot returned by the log buffer reader. */
export interface LogBufferSnapshot {
  readonly items: readonly LogEntry[];
  readonly totalBuffered: number;
  readonly capacity: number;
}

/** Write port for recording redacted operational log lines in memory. */
export interface ILogBufferWriter {
  append(entry: NewLogEntry): void;
}

/** Read port for querying recent buffered log lines. */
export interface ILogBufferReader {
  query(filter: LogBufferQuery): LogBufferSnapshot;
}

export const LOG_BUFFER_WRITER = Symbol('LOG_BUFFER_WRITER');
export const LOG_BUFFER_READER = Symbol('LOG_BUFFER_READER');
