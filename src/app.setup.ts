import { Logger, type LogLevel } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { LOG_BUFFER_WRITER, type ILogBufferWriter } from './common/application/log-buffer.js';
import type { AppConfig, NodeEnv } from './common/config/app-config.js';
import { buildCorsOptions } from './common/config/cors-config.js';
import { loadOpenApiDocument } from './common/openapi/openapi-document.js';
import { accessLogMiddleware } from './common/presentation/access-log.js';
import { correlationIdMiddleware } from './common/presentation/correlation-id.js';
import { GlobalExceptionFilter } from './common/presentation/global-exception-filter.js';
import { RequestContextInterceptor } from './common/presentation/request-context.interceptor.js';
import { createValidationPipe } from './common/presentation/validation.js';

/**
 * The levels the log writes. Production leaves out `debug`, the level of the start line of a use case with its
 * redacted input (SEC-WEB-06): in production the input is not even redacted (SEC-API-04).
 */
export function logLevelsFor(nodeEnv: NodeEnv): LogLevel[] {
  const levels: LogLevel[] = ['fatal', 'error', 'warn', 'log'];
  return nodeEnv === 'production' ? levels : [...levels, 'debug'];
}

/** Largest request body (SEC-API-04). Bigger ones are a 413 `payload-too-large`. */
export const MAX_BODY_SIZE = '100kb';

/** Swagger UI needs inline scripts and styles, so `/docs` gets a looser policy than the API (SEC-API-08). */
const docsHelmet = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
    },
  },
});
/** Admin panel uses external static JS/CSS only (`'self'`, no `'unsafe-inline'`, SEC-API-08). */
const adminHelmet = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
    },
  },
});
const apiHelmet = helmet();

function resolveLogBuffer(app: NestExpressApplication): ILogBufferWriter | undefined {
  try {
    return app.get<ILogBufferWriter>(LOG_BUFFER_WRITER, { strict: false });
  } catch {
    return undefined;
  }
}

function selectHelmet(path: string) {
  const lower = path.toLowerCase();
  if (lower.startsWith('/docs')) return docsHelmet;
  if (lower.startsWith('/admin')) return adminHelmet;
  return apiHelmet;
}

/**
 * Everything that is not a route (layer 4): the same setup for `main.ts` and for the tests, so the tests
 * exercise the real pipeline. Order matters: correlation id, access log, security headers, optional CORS,
 * body limit, then the global filter, pipe and the interceptor that hands the correlation id to the log of
 * the use cases (D-248), then Swagger. CORS stays off unless `CORS_ALLOWED_ORIGINS` is configured (SEC-API-08).
 */
export async function configureApp(app: NestExpressApplication, config: AppConfig): Promise<void> {
  // Behind Caddy the client IP comes from X-Forwarded-For; without this every client would share one limit.
  if (config.trustProxyHops > 0) app.set('trust proxy', config.trustProxyHops);

  const logBuffer = resolveLogBuffer(app);

  app.use(correlationIdMiddleware);
  app.use(accessLogMiddleware(new Logger('Access'), logBuffer));
  app.use((req: Request, res: Response, next: NextFunction) =>
    selectHelmet(req.path)(req, res, next),
  );
  const corsOptions = buildCorsOptions(config.corsAllowedOrigins);
  if (corsOptions !== undefined) app.enableCors(corsOptions);
  app.useBodyParser('json', { limit: MAX_BODY_SIZE });

  app.useGlobalFilters(new GlobalExceptionFilter(config.problemBaseUri, logBuffer));
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalInterceptors(new RequestContextInterceptor());

  SwaggerModule.setup('docs', app, await loadOpenApiDocument(), {
    customSiteTitle: 'Honeycomb Buzzle API',
  });
}
