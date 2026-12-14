/**
 * The cursor of the level download (D-48, RN-COM-77): a non-negative sequence position in the domain.
 * Encoding, decoding and PostgreSQL `bigint` bounds live in `ILevelCursorCodec` (layer 2/3).
 */
export const LevelCursor = {
  /** Where a download without a cursor starts: before the first change. */
  START: 0n,
} as const;
