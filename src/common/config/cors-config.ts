import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface.js';

export type RuntimeEnv = 'development' | 'test' | 'production';

/** HTTP methods used by the API contract (`docs/contracts/openapi.yaml`). */
export const CORS_ALLOWED_METHODS = ['GET', 'POST', 'PUT'] as const;
/** Headers the Flutter Web client sends on API requests. */
export const CORS_ALLOWED_HEADERS = ['Authorization', 'Content-Type'] as const;
/** Response headers the browser must be able to read on rate-limited (`429`) answers. */
export const CORS_EXPOSED_HEADERS = ['Retry-After'] as const;

const CORS_PROBLEM =
  'CORS_ALLOWED_ORIGINS: must be a comma-separated list of exact https origins (or loopback with a fixed port outside production), without paths or wildcards';

export interface CorsOriginsParseResult {
  readonly origins: readonly string[];
  readonly problem?: string;
}

function isLocalhostHttpOrigin(url: URL, nodeEnv: RuntimeEnv): boolean {
  return (
    nodeEnv !== 'production' &&
    url.protocol === 'http:' &&
    (url.hostname === 'localhost' || url.hostname === '127.0.0.1') &&
    url.port !== ''
  );
}

function isAllowedOriginEntry(entry: string, nodeEnv: RuntimeEnv): boolean {
  if (entry === '' || entry.includes('*') || entry.toLowerCase() === 'null') return false;

  let url: URL;
  try {
    url = new URL(entry);
  } catch {
    return false;
  }

  // Exact origin only: rejects paths, trailing slashes, queries, hashes, credentials, or redundant ports.
  if (entry !== url.origin || url.hostname === '') return false;
  if (url.protocol === 'https:') return true;
  return isLocalhostHttpOrigin(url, nodeEnv);
}

/**
 * Parses and validates `CORS_ALLOWED_ORIGINS` (SEC-API-08). An unset or blank value keeps CORS disabled.
 * Never echoes submitted origin values in the error message.
 */
export function parseCorsAllowedOrigins(
  raw: string | undefined,
  nodeEnv: RuntimeEnv,
): CorsOriginsParseResult {
  const trimmed = raw?.trim();
  if (trimmed === undefined || trimmed === '') {
    return { origins: [] };
  }

  const entries = trimmed.split(',').map((item) => item.trim());
  for (const entry of entries) {
    if (!isAllowedOriginEntry(entry, nodeEnv)) {
      return { origins: [], problem: CORS_PROBLEM };
    }
  }

  return { origins: Object.freeze([...new Set(entries)]) };
}

/**
 * Builds the single NestJS CORS configuration shared by production and tests, or `undefined` when CORS is off.
 */
export function buildCorsOptions(allowedOrigins: readonly string[]): CorsOptions | undefined {
  if (allowedOrigins.length === 0) return undefined;

  return {
    origin: [...allowedOrigins],
    methods: [...CORS_ALLOWED_METHODS],
    allowedHeaders: [...CORS_ALLOWED_HEADERS],
    exposedHeaders: [...CORS_EXPOSED_HEADERS],
    credentials: false,
    preflightContinue: false,
    optionsSuccessStatus: 204,
  };
}
