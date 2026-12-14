import type { ILevelCursorCodec } from '../application/level-cursor-codec.js';
import type { LevelCursorPosition } from '../domain/level-cursor.js';

/** The largest value of a PostgreSQL `bigint`, the type of `levels.change_seq`. */
const MAX_SEQUENCE = 9_223_372_036_854_775_807n;

/** The largest value of a PostgreSQL `xid8` (unsigned 64-bit integer), the type of `levels.change_xid`. */
const MAX_XID = 18_446_744_073_709_551_615n;

/**
 * Adapter of `ILevelCursorCodec` (layer 3, D-48, RN-COM-77): encodes `(change_xid, change_seq)` as canonical
 * base64url and rejects any cursor outside PostgreSQL `xid8`/`bigint` range or with non-canonical base64url spelling.
 */
export class Base64LevelCursorCodec implements ILevelCursorCodec {
  encode(position: LevelCursorPosition): string {
    const raw =
      position.xid === null
        ? position.seq.toString()
        : `${position.xid.toString()}:${position.seq.toString()}`;
    return Buffer.from(raw, 'utf8').toString('base64url');
  }

  decode(cursor: string): LevelCursorPosition | undefined {
    if (!/^[A-Za-z0-9_-]+$/.test(cursor)) return undefined;
    const text = Buffer.from(cursor, 'base64url').toString('utf8');

    const position = parseCursorText(text);
    if (position === undefined) return undefined;

    // Only the exact text this API writes: base64url has several spellings of the same bytes.
    return this.encode(position) === cursor ? position : undefined;
  }
}

function parseCursorText(text: string): LevelCursorPosition | undefined {
  const colon = text.indexOf(':');
  if (colon === -1) {
    const seq = parseBoundedBigInt(text, MAX_SEQUENCE);
    return seq === undefined ? undefined : { xid: null, seq };
  }
  const xidPart = text.slice(0, colon);
  const seqPart = text.slice(colon + 1);
  if (seqPart.includes(':')) return undefined;
  const xid = parseBoundedBigInt(xidPart, MAX_XID);
  const seq = parseBoundedBigInt(seqPart, MAX_SEQUENCE);
  return xid === undefined || seq === undefined ? undefined : { xid, seq };
}

function parseBoundedBigInt(part: string, max: bigint): bigint | undefined {
  if (!/^(0|[1-9][0-9]*)$/.test(part)) return undefined;
  const value = BigInt(part);
  return value <= max ? value : undefined;
}
