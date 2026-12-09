/**
 * Hides passwords, tokens and e-mails before anything is logged (SEC-WEB-06), with the same rules as the
 * `Redactor` of the app:
 *
 * - A value whose key names a secret becomes {@link Redactor.mask}. The key is compared in lower case and without
 *   `_`, `-` or spaces, and a part of it is enough: `pass` covers `password`, `auth` covers `Authorization`,
 *   `mail` covers `email`. It may hide more than needed; it never hides less.
 * - In any other text an e-mail address, a JWT, the token after `Bearer` and the value after a secret field name
 *   (`password: x`, `token=x`) become the mask.
 * - Objects and arrays are redacted inside, and so are the keys of an object. A `Date` is kept as its ISO text.
 * - Numbers, flags, `null` and `undefined` stay as they are.
 * - A text longer than {@link Redactor.maxText} characters becomes the mask without being read, and every pattern
 *   has bounded repetitions: redacting takes linear time, so a large body cannot block the API (SEC-API-04).
 *
 * The display name is not a secret: it is public in the ranking (D-163).
 */
export class Redactor {
  /** What a secret becomes. */
  static readonly mask = '***';

  /** How deep an object is redacted; deeper values become the mask, so a cycle cannot loop forever. */
  private static readonly maxDepth = 8;

  /** The longest text that is read; a longer one is hidden whole. */
  static readonly maxText = 512;

  private static readonly secretKeys = [
    'pass',
    'pwd',
    'token',
    'secret',
    'auth',
    'jwt',
    'bearer',
    'cookie',
    'session',
    'credential',
    'apikey',
    'refresh',
    'mail',
  ];

  private static readonly keySeparators = /[_\-\s]/g;
  private static readonly jwt = /eyJ[\w-]{1,512}\.[\w-]{1,512}\.[\w-]{0,512}/g;
  private static readonly bearer = /\b(Bearer)\s{1,8}[^\s,;)\]}]{1,512}/gi;
  private static readonly email = /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}/g;
  private static readonly secretField =
    /\b(\w{0,32}(?:pass|pwd|token|secret|auth|jwt|cookie|credential|api_?key|refresh)\w{0,32})(\s{0,8}[:=]\s{0,8})("[^"]{0,512}"|'[^']{0,512}'|[^\s,;)\]}]{1,512})/gi;

  /** `value` with its secrets replaced by the mask; `value` is not changed. */
  redact(value: unknown): unknown {
    return this.value(value, 0);
  }

  /** `text` with its e-mails, tokens and secret fields replaced by the mask. */
  redactText(text: string): string {
    if (text.length > Redactor.maxText) return Redactor.mask;
    return text
      .replace(Redactor.jwt, Redactor.mask)
      .replace(Redactor.bearer, `$1 ${Redactor.mask}`)
      .replace(Redactor.email, Redactor.mask)
      .replace(Redactor.secretField, `$1$2${Redactor.mask}`);
  }

  private value(value: unknown, depth: number): unknown {
    if (value === null || value === undefined) return value;
    if (typeof value === 'number' || typeof value === 'boolean') return value;
    if (typeof value === 'string') return this.redactText(value);
    if (typeof value === 'bigint') return value.toString();
    if (value instanceof Date) return value.toISOString();
    if (typeof value !== 'object') return Redactor.mask;
    if (depth >= Redactor.maxDepth) return Redactor.mask;
    if (Array.isArray(value)) return value.map((item) => this.value(item, depth + 1));
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        this.redactText(key),
        Redactor.isSecret(key) ? Redactor.mask : this.value(item, depth + 1),
      ]),
    );
  }

  private static isSecret(key: string): boolean {
    const normalized = key.toLowerCase().replace(Redactor.keySeparators, '');
    return Redactor.secretKeys.some((secret) => normalized.includes(secret));
  }
}
