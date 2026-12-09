import { Global, Module } from '@nestjs/common';
import { LOGGER, type ILogger } from '../application/logger.js';
import { METRICS, type IMetrics } from '../application/metrics.js';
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
 * the configuration, so a module only injects `USE_CASE_ASPECTS`.
 */
@Global()
@Module({
  providers: [
    { provide: LOGGER, useFactory: (): ILogger => new NestLogger() },
    {
      provide: METRICS,
      inject: [LOGGER],
      useFactory: (logger: ILogger) => new LoggerMetrics(logger),
    },
    {
      provide: USE_CASE_ASPECTS,
      inject: [LOGGER, METRICS, APP_CONFIG],
      useFactory: (logger: ILogger, metrics: IMetrics, config: AppConfig) =>
        new UseCaseAspects(logger, metrics, new SystemClock(), config.metricsBudgetMs),
    },
  ],
  exports: [LOGGER, METRICS, USE_CASE_ASPECTS],
})
export class AspectsModule {}
