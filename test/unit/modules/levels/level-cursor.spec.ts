import { describe, expect, it } from '@jest/globals';
import {
  LevelCursor,
  type LevelCursorPosition,
} from '../../../../src/modules/levels/domain/level-cursor.js';
import { Base64LevelCursorCodec } from '../../../../src/modules/levels/infrastructure/base64-level-cursor-codec.js';

describe('RN-COM-77 · cursor of the level download (D-48)', () => {
  const codec = new Base64LevelCursorCodec();

  it('should_start_from_zero_xid_and_zero_seq_when_there_is_no_cursor', () => {
    // Act + Assert
    expect(LevelCursor.START).toEqual({ xid: 0n, seq: 0n });
  });

  it('should_encode_xid_and_seq_as_base64url_when_both_are_given', () => {
    // Act
    const cursor = codec.encode({ xid: 100n, seq: 12n });

    // Assert
    expect(cursor).toBe(Buffer.from('100:12').toString('base64url'));
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it.each<LevelCursorPosition>([
    { xid: 0n, seq: 0n },
    { xid: 1n, seq: 99n },
    { xid: 100n, seq: 12n },
    { xid: 123_456_789_012n, seq: 987_654_321_098n },
    { xid: 9_223_372_036_854_775_807n, seq: 9_223_372_036_854_775_807n },
    { xid: null, seq: 12n },
  ])('should_decode_to_the_same_position_when_it_was_encoded (%p)', (position) => {
    // Act
    const decoded = codec.decode(codec.encode(position));

    // Assert
    expect(decoded).toEqual(position);
  });

  it('should_decode_a_legacy_sequence_only_cursor_with_null_xid', () => {
    // Arrange
    const legacy = Buffer.from('12').toString('base64url');

    // Act
    const decoded = codec.decode(legacy);

    // Assert
    expect(decoded).toEqual({ xid: null, seq: 12n });
  });

  it.each([
    ['not digits', Buffer.from('abc').toString('base64url')],
    ['non-numeric xid', Buffer.from('abc:12').toString('base64url')],
    ['non-numeric seq', Buffer.from('100:abc').toString('base64url')],
    ['a negative number', Buffer.from('-5').toString('base64url')],
    ['a negative xid', Buffer.from('-1:12').toString('base64url')],
    ['a negative seq', Buffer.from('100:-5').toString('base64url')],
    ['a decimal', Buffer.from('1.5').toString('base64url')],
    ['a decimal xid', Buffer.from('1.5:12').toString('base64url')],
    ['an empty value', ''],
    ['characters outside base64url', 'not valid!'],
    ['missing xid before colon', Buffer.from(':12').toString('base64url')],
    ['missing seq after colon', Buffer.from('100:').toString('base64url')],
    ['more than two parts', Buffer.from('1:2:3').toString('base64url')],
    ['leading zeros in xid', Buffer.from('01:12').toString('base64url')],
    ['leading zeros in seq', Buffer.from('100:012').toString('base64url')],
    [
      'a legacy sequence above the range of a bigint column',
      Buffer.from('9223372036854775808').toString('base64url'),
    ],
    [
      'an xid above the range of an xid8 column',
      Buffer.from('18446744073709551616:12').toString('base64url'),
    ],
    [
      'a seq above the range of a bigint column',
      Buffer.from('100:9223372036854775808').toString('base64url'),
    ],
    ['digits with spaces', Buffer.from(' 12 ').toString('base64url')],
    ['composite with spaces', Buffer.from(' 100:12 ').toString('base64url')],
    ['another spelling of the same bytes', 'MTJ'],
  ])('should_not_decode_when_the_cursor_is_%s', (_label, cursor) => {
    // Act
    const decoded = codec.decode(cursor);

    // Assert
    expect(decoded).toBeUndefined();
  });
});
