/** Extra fields of a log line. They are redacted before they reach a logger (SEC-WEB-06). */
export type LogData = Readonly<Record<string, unknown>>;

/**
 * Port of the log of the use cases (ARQ-03-API §4). Only the aspects use it: a use case never logs by itself
 * (D-42). The adapter adds the correlation id of the request (D-248), so layer 2 does not need to know it.
 */
export interface ILogger {
  /** Whether a debug line would be written. Data that is costly to build is built only when it is (SEC-API-04). */
  isDebugEnabled(): boolean;
  debug(message: string, data?: LogData): void;
  info(message: string, data?: LogData): void;
  warn(message: string, data?: LogData): void;
}

/** Injection token of the `ILogger` of the application. */
export const LOGGER = Symbol('LOGGER');
