import type { ILevelCursorCodec } from '../application/level-cursor-codec.js';

/** The largest value of a PostgreSQL `bigint`, the type of `levels.change_seq`. */
const MAX_SEQUENCE = 9_223_372_036_854_775_807n;

/**
 * Adapter of `ILevelCursorCodec` (layer 3, D-48, RN-COM-77): encodes `change_seq` as canonical base64url
 * and rejects any cursor outside PostgreSQL `bigint` range or with non-canonical base64url spelling.
 */
export class Base64LevelCursorCodec implements ILevelCursorCodec {
  encode(sequence: bigint): string {
    return Buffer.from(sequence.toString(), 'utf8').toString('base64url');
  }

  decode(cursor: string): bigint | undefined {
    if (!/^[A-Za-z0-9_-]+$/.test(cursor)) return undefined;
    const text = Buffer.from(cursor, 'base64url').toString('utf8');
    if (!/^(0|[1-9][0-9]*)$/.test(text)) return undefined;
    const sequence = BigInt(text);
    // Only the exact text this API writes: base64url has several spellings of the same bytes.
    return sequence <= MAX_SEQUENCE && this.encode(sequence) === cursor ? sequence : undefined;
  }
}
