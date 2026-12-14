import type { LevelCursorPosition } from '../domain/level-cursor.js';

/**
 * Port for encoding and decoding opaque level-download cursors (layer 2, D-48, RN-COM-77).
 * The wire format (base64url) and storage bounds (`bigint`/`xid8`) belong to the infrastructure adapter.
 */
export interface ILevelCursorCodec {
  encode(position: LevelCursorPosition): string;
  decode(cursor: string): LevelCursorPosition | undefined;
}
