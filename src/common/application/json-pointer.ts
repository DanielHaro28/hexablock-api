import type { DomainIssue, DomainPathSegment, FieldError } from '../domain/domain-error.js';

/**
 * Escapes one segment of a JSON Pointer (RFC 6901 §3): `~` becomes `~0` and `/` becomes `~1` (in that order, so
 * the `~` of `~1` is not escaped again).
 */
export function escapeJsonPointerToken(segment: string): string {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}

/** The pointer of a path from the root of a document, e.g. `['variant', 'figure', 0]` -> `'/variant/figure/0'`. */
export function jsonPointer(...segments: readonly DomainPathSegment[]): string {
  return segments.map((segment) => `/${escapeJsonPointerToken(String(segment))}`).join('');
}

/** Converts a domain issue (logical path + rule code) into an RFC 6901 `FieldError`. */
export function toFieldError(issue: DomainIssue): FieldError {
  return { pointer: jsonPointer(...issue.path), code: issue.code };
}

/** Converts a list of domain issues into RFC 6901 `FieldError` entries. */
export function toFieldErrors(issues: readonly DomainIssue[]): FieldError[] {
  return issues.map(toFieldError);
}
