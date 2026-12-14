/**
 * Port for encoding and decoding opaque level-download cursors (layer 2, D-48, RN-COM-77).
 * The wire format (base64url) and storage bounds (`bigint`) belong to the infrastructure adapter.
 */
export interface ILevelCursorCodec {
  encode(sequence: bigint): string;
  decode(cursor: string): bigint | undefined;
}
