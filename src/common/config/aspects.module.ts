import { Global, Module } from '@nestjs/common';
import { CLOCK, type IClock } from '../application/clock.js';
import {
  LOG_BUFFER_READER,
  LOG_BUFFER_WRITER,
  type ILogBufferWriter,
} from '../application/log-buffer.js';
import { LOGGER, type ILogger } from '../application/logger.js';
import { METRICS, type IMetrics } from '../application/metrics.js';
import { InMemoryLogBuffer } from '../infrastructure/in-memory-log-buffer.js';
import { LoggerMetrics } from '../infrastructure/logger-metrics.js';
import { NestLogger } from '../infrastructure/nest-logger.js';
import { SystemClock } from '../infrastructure/system-clock.js';
import type { AppConfig } from './app-config.js';
import { APP_CONFIG } from './config.module.js';
import { UseCaseAspects } from './use-case-aspects.js';

/** Injection token of the `UseCaseAspects` every module uses to wrap its use cases. */
export const USE_CASE_ASPECTS = Symbol('USE_CASE_ASPECTS');

/**
 * Layer 4: the ports of the aspects (D-42) wired to their adapters, once for the whole API. It is global, like
 * the configuration, so a module only injects `USE_CASE_ASPECTS`, and the one `CLOCK` of the API.
 */
@Global()
@Module({
  providers: [
    { provide: CLOCK, useClass: SystemClock },
    InMemoryLogBuffer,
    { provide: LOG_BUFFER_WRITER, useExisting: InMemoryLogBuffer },
    { provide: LOG_BUFFER_READER, useExisting: InMemoryLogBuffer },
    {
      provide: LOGGER,
      inject: [LOG_BUFFER_WRITER],
      useFactory: (buffer: ILogBufferWriter): ILogger =>
        new NestLogger(undefined, undefined, buffer),
    },
    {
      provide: METRICS,
      inject: [LOGGER],
      useFactory: (logger: ILogger) => new LoggerMetrics(logger),
    },
    {
      provide: USE_CASE_ASPECTS,
      inject: [LOGGER, METRICS, CLOCK, APP_CONFIG],
      useFactory: (logger: ILogger, metrics: IMetrics, clock: IClock, config: AppConfig) =>
        new UseCaseAspects(logger, metrics, clock, config.metricsBudgetMs),
    },
  ],
  exports: [CLOCK, LOGGER, METRICS, USE_CASE_ASPECTS, LOG_BUFFER_WRITER, LOG_BUFFER_READER],
})
export class AspectsModule {}
