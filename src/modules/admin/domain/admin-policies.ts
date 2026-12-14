export interface Pagination {
  readonly limit: number;
  readonly offset: number;
}

const DEFAULT_LIMIT = 20;
const DEFAULT_MAX_LIMIT = 100;
const DEFAULT_MAX_QUERY_LENGTH = 120;

/**
 * Masks an email address for read-only admin views so raw emails are never exposed (SEC-API-03).
 */
export function maskEmail(email: string): string {
  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex === email.length - 1) return '***';
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  if (local.length === 1) return `*@${domain}`;
  return `${local[0]}***@${domain}`;
}

/** Normalizes pagination bounds to prevent unbounded reads (SEC-API-04). */
export function normalizePagination(
  limit?: number,
  offset?: number,
  maxLimit: number = DEFAULT_MAX_LIMIT,
  defaultLimit: number = DEFAULT_LIMIT,
): Pagination {
  const safeLimit =
    limit !== undefined && Number.isFinite(limit)
      ? Math.min(maxLimit, Math.max(1, Math.trunc(limit)))
      : defaultLimit;
  const safeOffset =
    offset !== undefined && Number.isFinite(offset) ? Math.max(0, Math.trunc(offset)) : 0;
  return { limit: safeLimit, offset: safeOffset };
}

/** Trims and bounds free-text search queries. */
export function normalizeSearchQuery(
  q?: string,
  maxLength: number = DEFAULT_MAX_QUERY_LENGTH,
): string | undefined {
  const trimmed = q?.trim();
  if (trimmed === undefined || trimmed.length === 0) return undefined;
  return trimmed.slice(0, maxLength);
}
