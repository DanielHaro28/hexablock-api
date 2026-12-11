/**
 * JSON Pointer (RFC 6901), the `pointer` of every `FieldError` (D-51). Plain TypeScript: no NestJS, no HTTP.
 */

/**
 * RFC 6901 §3: `~` is `~0` and `/` is `~1`. The order matters: `~` goes first, so the `~` that `~1` adds is not
 * escaped again.
 */
export function escapeJsonPointerToken(token: string): string {
  return token.replaceAll('~', '~0').replaceAll('/', '~1');
}

/** The pointer of a path from the root: each segment escaped and after a `/` (`jsonPointer()` is the root, ''). */
export function jsonPointer(...segments: readonly (string | number)[]): string {
  return segments.map((segment) => `/${escapeJsonPointerToken(String(segment))}`).join('');
}
