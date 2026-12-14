/** The largest value of a PostgreSQL `bigint`, the type of `levels.change_seq`. */
const MAX_SEQUENCE = 9_223_372_036_854_775_807n;

/** The largest value of a PostgreSQL `xid8` (unsigned 64-bit integer), the type of `levels.change_xid`. */
const MAX_XID = 18_446_744_073_709_551_615n;

/**
 * Position in the level download order: `(change_xid, change_seq)` for new cursors, or `xid: null` for legacy
 * sequence-only cursors issued before `change_xid` existed (D-48, RN-COM-77).
 */
export interface LevelCursorPosition {
  readonly xid: bigint | null;
  readonly seq: bigint;
}

/**
 * The cursor of the level download (D-48, RN-COM-77): the last `(change_xid, change_seq)` that was delivered,
 * written in base64url. It is opaque for the app, which only stores it and sends it back.
 */
export const LevelCursor = {
  /** Where a download without a cursor starts: before the first change. */
  START: { xid: 0n, seq: 0n } as LevelCursorPosition,

  encode(position: LevelCursorPosition): string {
    const raw =
      position.xid === null
        ? position.seq.toString()
        : `${position.xid.toString()}:${position.seq.toString()}`;
    return Buffer.from(raw, 'utf8').toString('base64url');
  },

  /** The position of a cursor, or `undefined` when it is not one this API could have issued. */
  decode(cursor: string): LevelCursorPosition | undefined {
    if (!/^[A-Za-z0-9_-]+$/.test(cursor)) return undefined;
    const text = Buffer.from(cursor, 'base64url').toString('utf8');

    const position = parseCursorText(text);
    if (position === undefined) return undefined;

    // Only the exact text this API writes: base64url has several spellings of the same bytes.
    return LevelCursor.encode(position) === cursor ? position : undefined;
  },
} as const;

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
