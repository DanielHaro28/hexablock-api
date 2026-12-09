import { describe, expect, it } from '@jest/globals';
import { Redactor } from '../../../src/common/application/aspects/redactor.js';

// D-231: `Redactor` is a pure function, so it is tested directly, without a Testing API.
describe('SEC-WEB-06 · Redactor', () => {
  const redactor = new Redactor();

  it('should_hide_the_value_when_its_key_names_a_secret', () => {
    // Arrange
    const input = {
      password: 'p',
      newPassword: 'p',
      accessToken: 't',
      Authorization: 'a',
      email: 'e',
    };

    // Act
    const redacted = redactor.redact(input);

    // Assert
    expect(redacted).toEqual({
      password: '***',
      newPassword: '***',
      accessToken: '***',
      Authorization: '***',
      email: '***',
    });
  });

  it('should_hide_emails_jwts_and_bearer_tokens_when_they_appear_inside_a_text', () => {
    // Arrange
    const text =
      'from ana@example.com with Bearer abc.def and eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln and token=xyz';

    // Act
    const redacted = redactor.redactText(text);

    // Assert
    expect(redacted).toBe('from *** with Bearer *** and *** and token=***');
  });

  it('should_redact_inside_nested_objects_and_arrays_when_the_input_has_them', () => {
    // Arrange
    const input = {
      user: { id: 'user-1', contacts: ['ana@example.com', 7] },
      items: [{ token: 'x' }],
    };

    // Act
    const redacted = redactor.redact(input);

    // Assert
    expect(redacted).toEqual({
      user: { id: 'user-1', contacts: ['***', 7] },
      items: [{ token: '***' }],
    });
  });

  it('should_keep_numbers_flags_dates_and_the_display_name_when_they_are_not_secrets', () => {
    // Arrange
    const input = {
      displayName: 'AnaP',
      score: 1200,
      won: true,
      gone: null,
      at: new Date('2026-12-09T12:00:00Z'),
    };

    // Act
    const redacted = redactor.redact(input);

    // Assert
    expect(redacted).toEqual({
      displayName: 'AnaP',
      score: 1200,
      won: true,
      gone: null,
      at: '2026-12-09T12:00:00.000Z',
    });
  });

  it('should_stop_with_the_mask_when_an_object_refers_to_itself', () => {
    // Arrange
    const input: Record<string, unknown> = { id: 'a' };
    input.self = input;

    // Act
    const redacted = JSON.stringify(redactor.redact(input));

    // Assert
    expect(redacted).toContain('"***"');
  });

  it('should_hide_a_text_whole_when_it_is_longer_than_the_limit', () => {
    // Arrange
    const text = 'a'.repeat(Redactor.maxText + 1);

    // Act
    const redacted = redactor.redactText(text);

    // Assert
    expect(redacted).toBe('***');
  });
});

describe('SEC-API-04 · Redactor', () => {
  const redactor = new Redactor();

  it.each([
    ['one text of 100 KB', 'a'.repeat(100_000)],
    ['texts just under the limit that look like e-mails', Array(200).fill('a'.repeat(511))],
    [
      'texts just under the limit that look like secret fields',
      Array(200).fill('pass'.repeat(127)),
    ],
    ['texts of many e-mails without a domain', Array(200).fill('a@'.repeat(255))],
  ])('should_redact_a_body_of_100_kb_in_little_time_when_it_has_%s', (_case, body) => {
    // Arrange
    const started = performance.now();

    // Act
    redactor.redact({ body });

    // Assert
    expect(performance.now() - started).toBeLessThan(250);
  });
});

describe('SEC-WEB-06 · Redactor input', () => {
  const redactor = new Redactor();

  it('should_not_change_the_input_when_it_redacts_it', () => {
    // Arrange
    const input = { password: 'p' };

    // Act
    redactor.redact(input);

    // Assert
    expect(input).toEqual({ password: 'p' });
  });
});
