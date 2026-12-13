import { expect } from '@jest/globals';
import { JwtService } from '@nestjs/jwt';
import type { AppConfig } from '../../../src/common/config/app-config.js';
import { UnauthorizedError } from '../../../src/common/domain/domain-error.js';
import type { IssuedToken } from '../../../src/modules/auth/application/token-issuer.js';
import type { AuthenticatedUser } from '../../../src/modules/auth/application/token-verifier.js';
import { JwtTokenIssuer } from '../../../src/modules/auth/infrastructure/jwt-token-issuer.js';
import { JwtTokenVerifier } from '../../../src/modules/auth/infrastructure/jwt-token-verifier.js';
import { TEST_JWT_SECRET } from '../test-jwt.js';

const ANOTHER_SECRET = 'another-secret-with-more-than-32-bytes-9876543210';
/** A time far in the future, for a token made by hand. */
const FAR_FUTURE = 9_999_999_999;

function base64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/**
 * The session tokens, `JwtTokenIssuer` and `JwtTokenVerifier`, as a test sees them (SEC-API-02, D-44, D-231).
 *
 * `given…` makes the token that reaches the verifier (valid, expired, altered, signed another way) and returns
 * this API so the calls chain; a single `when…` issues a token or verifies the one given; `then…` checks the
 * token issued (its header and payload, read with the secret of the API) or the answer of the verifier. Both
 * adapters share a `JwtService` with a test secret, and tokens last 24 hours.
 */
export class TokenTestApi {
  private readonly jwt = new JwtService({ secret: TEST_JWT_SECRET });
  private readonly config = {
    jwtSecret: TEST_JWT_SECRET,
    jwtExpiresInSeconds: 86_400,
  } as AppConfig;
  private token = '';
  private issued: IssuedToken | undefined;
  private caller: AuthenticatedUser | undefined;
  private error: unknown;

  /** A token signed with the secret of the API, HS256 and a minute to live, unless the test says otherwise. */
  givenATokenFor(
    payload: Record<string, unknown>,
    {
      algorithm = 'HS256',
      expiresIn = 60,
    }: { algorithm?: 'HS256' | 'HS512'; expiresIn?: number } = {},
  ): this {
    this.token = this.jwt.sign(payload, { algorithm, expiresIn });
    return this;
  }

  givenATokenThatExpired(): this {
    return this.givenATokenFor({ sub: 'user-1', role: 'USER' }, { expiresIn: -10 });
  }

  /** A valid token whose payload now says ADMIN, with the signature of the USER one. */
  givenATokenWhosePayloadWasAltered(): this {
    const [header = '', , signature = ''] = this.jwt
      .sign({ sub: 'user-1', role: 'USER' }, { algorithm: 'HS256', expiresIn: 60 })
      .split('.');
    this.token = [
      header,
      base64url({ sub: 'user-1', role: 'ADMIN', exp: FAR_FUTURE }),
      signature,
    ].join('.');
    return this;
  }

  givenATokenSignedWithAnotherSecret(): this {
    this.token = new JwtService({ secret: ANOTHER_SECRET }).sign(
      { sub: 'user-1', role: 'USER' },
      { expiresIn: 60 },
    );
    return this;
  }

  /** An unsigned token (`alg: none`) that claims to be an admin. */
  givenAnUnsignedToken(): this {
    this.token = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({
      sub: 'user-1',
      role: 'ADMIN',
      exp: FAR_FUTURE,
    })}.`;
    return this;
  }

  givenTheText(token: string): this {
    this.token = token;
    return this;
  }

  async whenATokenIsIssuedFor(subject: AuthenticatedUser): Promise<void> {
    this.issued = await new JwtTokenIssuer(this.jwt, this.config).issue(subject);
  }

  async whenTheTokenIsVerified(): Promise<void> {
    try {
      this.caller = await new JwtTokenVerifier(this.jwt).verify(this.token);
    } catch (error) {
      this.error = error;
    }
  }

  thenItIsSignedWith(algorithm: string): void {
    const [header = ''] = this.issuedToken().split('.');
    const decoded = JSON.parse(Buffer.from(header, 'base64url').toString('utf8')) as {
      alg: string;
    };
    expect(decoded.alg).toBe(algorithm);
  }

  /** The token lasts those seconds and the answer says so. */
  async thenItLastsAndSaysSo(seconds: number): Promise<void> {
    const payload = await this.payload();
    expect(this.issued?.expiresIn).toBe(seconds);
    expect(Number(payload['exp']) - Number(payload['iat'])).toBe(seconds);
  }

  /** The payload has only the user id (`sub`) and the role, besides the times. */
  async thenItCarriesOnly(subject: AuthenticatedUser): Promise<void> {
    const payload = await this.payload();
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'role', 'sub']);
    expect(payload).toMatchObject({ sub: subject.userId, role: subject.role });
  }

  async thenAnotherSecretCannotVerifyIt(): Promise<void> {
    const other = new JwtService({ secret: ANOTHER_SECRET });
    await expect(
      other.verifyAsync(this.issuedToken(), { algorithms: ['HS256'] }),
    ).rejects.toThrow();
  }

  thenTheCallerIs(caller: AuthenticatedUser): void {
    expect(this.error).toBeUndefined();
    expect(this.caller).toEqual(caller);
  }

  /** An `UnauthorizedError` that says a token arrived and it was not valid. */
  thenTheTokenIsRejectedAsInvalid(): void {
    expect(this.error).toBeInstanceOf(UnauthorizedError);
    expect((this.error as UnauthorizedError).invalidToken).toBe(true);
  }

  private issuedToken(): string {
    if (this.issued === undefined) throw new Error('No token was issued');
    return this.issued.accessToken;
  }

  private payload(): Promise<Record<string, unknown>> {
    return this.jwt.verifyAsync<Record<string, unknown>>(this.issuedToken(), {
      algorithms: ['HS256'],
    });
  }
}
