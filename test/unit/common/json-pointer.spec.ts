import { describe, expect, it } from '@jest/globals';
import {
  escapeJsonPointerToken,
  jsonPointer,
} from '../../../src/common/application/json-pointer.js';

// D-231: these are pure functions, so they are tested directly, without a Testing API.
describe('RFC 6901 · JSON Pointer', () => {
  it('should_escape_the_tilde_before_the_slash_when_the_token_has_both', () => {
    // Arrange
    const token = 'a/b~c~1';

    // Act
    const escaped = escapeJsonPointerToken(token);

    // Assert: `~1` in the token stays `~01`, it does not become `/`
    expect(escaped).toBe('a~1b~0c~01');
  });

  it('should_keep_the_token_when_it_has_no_tilde_or_slash', () => {
    // Arrange
    const token = 'fit-hex-001';

    // Act
    const escaped = escapeJsonPointerToken(token);

    // Assert
    expect(escaped).toBe('fit-hex-001');
  });

  it('should_join_every_segment_after_a_slash_when_the_path_has_names_and_indexes', () => {
    // Arrange
    const segments = ['variant', 'solution', 'a/b', 0] as const;

    // Act
    const pointer = jsonPointer(...segments);

    // Assert
    expect(pointer).toBe('/variant/solution/a~1b/0');
  });

  it('should_return_the_root_when_there_are_no_segments', () => {
    // Act
    const pointer = jsonPointer();

    // Assert
    expect(pointer).toBe('');
  });

  it('should_keep_an_empty_segment_when_a_name_is_empty', () => {
    // Act
    const pointer = jsonPointer('sections', '');

    // Assert
    expect(pointer).toBe('/sections/');
  });
});
