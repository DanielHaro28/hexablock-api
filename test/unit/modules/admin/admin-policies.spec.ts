import { describe, expect, it } from '@jest/globals';
import {
  maskEmail,
  normalizePagination,
  normalizeSearchQuery,
} from '../../../../src/modules/admin/domain/admin-policies.js';

describe('Admin policies (domain)', () => {
  describe('SEC-API-03 · maskEmail', () => {
    it('should_mask_local_part_and_keep_domain_when_email_is_valid', () => {
      // Act
      const maskedLong = maskEmail('daniel@example.com');
      const maskedShort = maskEmail('ab@hexablock.dev');

      // Assert
      expect(maskedLong).toBe('d***@example.com');
      expect(maskedShort).toBe('a***@hexablock.dev');
    });

    it('should_hide_local_part_when_email_has_single_char_or_is_invalid', () => {
      // Act
      const singleChar = maskEmail('a@example.com');
      const invalid = maskEmail('not-an-email');

      // Assert
      expect(singleChar).toBe('*@example.com');
      expect(invalid).toBe('***');
    });
  });

  describe('normalizePagination', () => {
    it('should_apply_defaults_and_clamp_bounds_when_values_are_missing_or_out_of_range', () => {
      // Act
      const defaults = normalizePagination();
      const clamped = normalizePagination(500, -10);
      const minLimit = normalizePagination(0, 15);

      // Assert
      expect(defaults).toEqual({ limit: 20, offset: 0 });
      expect(clamped).toEqual({ limit: 100, offset: 0 });
      expect(minLimit).toEqual({ limit: 1, offset: 15 });
    });
  });

  describe('normalizeSearchQuery', () => {
    it('should_trim_and_truncate_or_return_undefined_when_empty', () => {
      // Act
      const missing = normalizeSearchQuery(undefined);
      const blank = normalizeSearchQuery('   ');
      const trimmed = normalizeSearchQuery('  alice  ');
      const truncated = normalizeSearchQuery('a'.repeat(150), 120);

      // Assert
      expect(missing).toBeUndefined();
      expect(blank).toBeUndefined();
      expect(trimmed).toBe('alice');
      expect(truncated).toHaveLength(120);
    });
  });
});
