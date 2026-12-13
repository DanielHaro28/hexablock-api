/**
 * Configuration read from environment variables and validated at startup (ARQ-01-API §7): when a variable is
 * missing or invalid the API does not start. Errors name the variable, never its value (JWT_SECRET, passwords).
 */

import {
  DEFAULT_SCORE_CAPS,
  type ScoreCaps,
} from '../../modules/progress/domain/progress-variant-registry.js';
import { parseCorsAllowedOrigins, type RuntimeEnv } from './cors-config.js';

export type NodeEnv = RuntimeEnv;

export interface AppConfig {
  readonly nodeEnv: NodeEnv;
  readonly port: number;
  readonly databaseUrl: string;
  /** HS256 secret, at least 32 bytes (SEC-API-02). */
  readonly jwtSecret: string;
  /** Lifetime of the access token, at most 24 h (D-44). */
  readonly jwtExpiresInSeconds: number;
  /** Public base URI of the problem types: `type` = this + `code` (D-51). */
  readonly problemBaseUri: string;
  /** Requests per minute and IP on every route (SEC-API-04). */
  readonly throttleLimit: number;
  /** Requests per minute and IP on `/v1/auth/*`, the strictest limit (SEC-API-04). */
  readonly throttleAuthLimit: number;
  /** Reverse proxies in front of the API (Caddy = 1), so the client IP is read from X-Forwarded-For. 0 = none. */
  readonly trustProxyHops: number;
  /** A run of `SyncProgress` or `GetLeaderboard` that takes longer is reported as a warning (D-247). */
  readonly metricsBudgetMs: number;
  /** The highest score each variant with a score accepts in a sync (RN-COM-108). */
  readonly scoreCaps: ScoreCaps;
  /** Exact browser origins allowed for CORS; empty keeps CORS disabled (SEC-API-08). */
  readonly corsAllowedOrigins: readonly string[];
}

export const MIN_JWT_SECRET_BYTES = 32;
export const MAX_JWT_LIFETIME_SECONDS = 86_400;
/** The budget of `MetricsAspect` when `METRICS_BUDGET_MS` is not set (D-247). */
export const DEFAULT_METRICS_BUDGET_MS = 500;

/**
 * The largest score cap: `best_attempts.score` is a PostgreSQL `integer`, so a higher cap would let through a score
 * that the database cannot store.
 */
export const MAX_SCORE_CAP = 2_147_483_647;

const NODE_ENVS: readonly NodeEnv[] = ['development', 'test', 'production'];
const PROBLEM_BASE_URI_PATTERN = /^https:\/\/[^/\s]+\/problems\/$/;

/** Thrown when the environment is not valid. `problems` lists "NAME: reason" lines without values. */
export class ConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Invalid configuration:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

export function loadConfig(env: Readonly<Record<string, string | undefined>>): AppConfig {
  const problems: string[] = [];

  const text = (name: string): string | undefined => {
    const value = env[name]?.trim();
    return value === undefined || value === '' ? undefined : value;
  };
  const required = (name: string): string => {
    const value = text(name);
    if (value === undefined) problems.push(`${name}: is required`);
    return value ?? '';
  };
  const integer = (name: string, fallback: number, min: number, max: number): number => {
    const raw = text(name);
    if (raw === undefined) return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < min || value > max) {
      problems.push(`${name}: must be an integer from ${min} to ${max}`);
      return fallback;
    }
    return value;
  };

  const nodeEnvRaw = text('NODE_ENV') ?? 'development';
  if (!NODE_ENVS.includes(nodeEnvRaw as NodeEnv)) {
    problems.push(`NODE_ENV: must be one of ${NODE_ENVS.join(', ')}`);
  }

  const port = integer('PORT', 3000, 1, 65_535);

  const databaseUrl = required('DATABASE_URL');
  if (databaseUrl !== '' && !/^postgres(ql)?:\/\//.test(databaseUrl)) {
    problems.push('DATABASE_URL: must be a postgresql:// URL');
  }

  const jwtSecret = required('JWT_SECRET');
  if (jwtSecret !== '' && Buffer.byteLength(jwtSecret, 'utf8') < MIN_JWT_SECRET_BYTES) {
    problems.push(`JWT_SECRET: must have at least ${MIN_JWT_SECRET_BYTES} bytes (SEC-API-02)`);
  }

  const jwtExpiresInSeconds = integer(
    'JWT_EXPIRES_IN_SECONDS',
    MAX_JWT_LIFETIME_SECONDS,
    1,
    MAX_JWT_LIFETIME_SECONDS,
  );

  const problemBaseUri = required('PROBLEM_BASE_URI');
  if (problemBaseUri !== '' && !PROBLEM_BASE_URI_PATTERN.test(problemBaseUri)) {
    problems.push('PROBLEM_BASE_URI: must look like https://<public host>/problems/');
  }

  const throttleLimit = integer('THROTTLE_LIMIT', 100, 1, 10_000);
  const throttleAuthLimit = integer('THROTTLE_AUTH_LIMIT', 5, 1, 1_000);
  const trustProxyHops = integer('TRUST_PROXY_HOPS', 0, 0, 5);
  const metricsBudgetMs = integer('METRICS_BUDGET_MS', DEFAULT_METRICS_BUDGET_MS, 1, 60_000);
  const scoreCaps: ScoreCaps = {
    'hexa-lines': integer(
      'SCORE_CAP_HEXA_LINES',
      DEFAULT_SCORE_CAPS['hexa-lines'],
      1,
      MAX_SCORE_CAP,
    ),
    'hexa-merge': integer(
      'SCORE_CAP_HEXA_MERGE',
      DEFAULT_SCORE_CAPS['hexa-merge'],
      1,
      MAX_SCORE_CAP,
    ),
    'hexa-sort': integer('SCORE_CAP_HEXA_SORT', DEFAULT_SCORE_CAPS['hexa-sort'], 1, MAX_SCORE_CAP),
  };

  const corsResult = parseCorsAllowedOrigins(text('CORS_ALLOWED_ORIGINS'), nodeEnvRaw as NodeEnv);
  if (corsResult.problem !== undefined) problems.push(corsResult.problem);

  if (problems.length > 0) throw new ConfigError(problems);

  return {
    nodeEnv: nodeEnvRaw as NodeEnv,
    port,
    databaseUrl,
    jwtSecret,
    jwtExpiresInSeconds,
    problemBaseUri,
    throttleLimit,
    throttleAuthLimit,
    trustProxyHops,
    metricsBudgetMs,
    scoreCaps,
    corsAllowedOrigins: corsResult.origins,
  };
}
