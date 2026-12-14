/**
 * Position in the level download order: `(change_xid, change_seq)` for new cursors, or `xid: null` for legacy
 * sequence-only cursors issued before `change_xid` existed (D-48, RN-COM-77).
 */
export interface LevelCursorPosition {
  readonly xid: bigint | null;
  readonly seq: bigint;
}

/**
 * The cursor of the level download (D-48, RN-COM-77): a non-negative `(change_xid, change_seq)` position in the domain.
 * Encoding, decoding and PostgreSQL `bigint`/`xid8` bounds live in `ILevelCursorCodec` (layer 2/3).
 */
export const LevelCursor = {
  /** Where a download without a cursor starts: before the first change. */
  START: { xid: 0n, seq: 0n } as LevelCursorPosition,
} as const;
