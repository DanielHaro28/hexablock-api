import { expect } from '@jest/globals';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type request from 'supertest';
import { UserMother } from '../mothers/user.mother.js';
import { createTestApp } from '../test-app.js';
import { contractChecker, HttpTestApi, type ContractChecker } from './http.test-api.js';

const TEST_JWT_SECRET = 'a-test-secret-with-more-than-32-bytes-0123456789';
const PROBLEM_JSON = /^application\/problem\+json/;

export interface CorsAppOptions {
  /** Comma-separated origins for `CORS_ALLOWED_ORIGINS`. Omit to leave unset. */
  readonly corsAllowedOrigins?: string;
  /** Global rate limit per minute (`THROTTLE_LIMIT`). */
  readonly globalLimit?: number;
  /** Strict auth rate limit per minute (`THROTTLE_AUTH_LIMIT`). */
  readonly authLimit?: number;
}

/**
 * HTTP Testing API for CORS behavior across preflight, authenticated, error, rate-limited,
 * and non-browser requests (SEC-API-08, D-231).
 */
export class CorsHttpTestApi extends HttpTestApi {
  private origin: string | undefined;
  private token: string | undefined;

  private constructor(app: NestExpressApplication, contract: ContractChecker) {
    super(app, undefined, contract);
  }

  static async start(options: CorsAppOptions = {}): Promise<CorsHttpTestApi> {
    const env: Record<string, string> = {};
    if (options.corsAllowedOrigins !== undefined) {
      env['CORS_ALLOWED_ORIGINS'] = options.corsAllowedOrigins;
    }
    if (options.globalLimit !== undefined) env['THROTTLE_LIMIT'] = String(options.globalLimit);
    if (options.authLimit !== undefined) env['THROTTLE_AUTH_LIMIT'] = String(options.authLimit);

    const app = await createTestApp({ env });
    return new CorsHttpTestApi(app, await contractChecker());
  }

  givenOrigin(origin: string): this {
    this.origin = origin;
    return this;
  }

  givenNoOrigin(): this {
    this.origin = undefined;
    return this;
  }

  givenValidToken(): this {
    const caller = UserMother.caller();
    this.token = new JwtService({ secret: TEST_JWT_SECRET }).sign(
      { sub: caller.userId, role: caller.role },
      { algorithm: 'HS256', expiresIn: 60 },
    );
    return this;
  }

  givenInvalidToken(): this {
    this.token = 'invalid.jwt.token';
    return this;
  }

  givenNoToken(): this {
    this.token = undefined;
    return this;
  }

  givenHealthChecks(times: number): this {
    return this.arrange(async () => {
      for (let i = 0; i < times; i++) await this.server().get('/health');
    });
  }

  async whenPreflightIsSent(
    path: string,
    requestMethod: string,
    requestHeaders?: string,
  ): Promise<void> {
    await this.arranged();
    let call = this.withOrigin(this.server().options(path)).set(
      'Access-Control-Request-Method',
      requestMethod,
    );
    if (requestHeaders !== undefined) {
      call = call.set('Access-Control-Request-Headers', requestHeaders);
    }
    this.answers = [await call];
  }

  async whenGetIsSent(path: string): Promise<void> {
    await this.arranged();
    const call = this.withToken(this.withOrigin(this.server().get(path)), this.token);
    this.answers = [await call];
  }

  async whenPostJsonIsSent(path: string, body: object): Promise<void> {
    await this.arranged();
    const call = this.withToken(this.withOrigin(this.server().post(path)), this.token).send(body);
    this.answers = [await call];
  }

  thenTheAnswerIsAProblem(status: number, code: string): void {
    const answer = this.last();
    expect(answer.status).toBe(status);
    expect(answer.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(this.contract.problemErrors(answer.body)).toEqual([]);
    expect((answer.body as { code: string }).code).toBe(code);
  }

  thenTheChallengeHeaderIsPresent(): void {
    expect(this.last().headers['www-authenticate']).toBeDefined();
  }

  thenItSaysWhenToRetry(): void {
    expect(Number(this.last().headers['retry-after'])).toBeGreaterThanOrEqual(1);
  }

  thenTheAllowedOriginIs(origin: string): void {
    expect(this.last().headers['access-control-allow-origin']).toBe(origin);
  }

  thenNoOriginIsAllowed(): void {
    expect(this.last().headers['access-control-allow-origin']).toBeUndefined();
  }

  thenNoCredentialsAreAllowed(): void {
    expect(this.last().headers['access-control-allow-credentials']).toBeUndefined();
  }

  thenVaryIncludesOrigin(): void {
    const vary = this.headerList('vary');
    expect(vary).toContain('origin');
  }

  thenTheAllowedMethodsAre(allowed: readonly string[], forbidden: readonly string[]): void {
    const methods = this.headerList('access-control-allow-methods');
    for (const method of allowed) expect(methods).toContain(method.toLowerCase());
    for (const method of forbidden) expect(methods).not.toContain(method.toLowerCase());
  }

  thenTheAllowedHeadersInclude(...headers: readonly string[]): void {
    const allowed = this.headerList('access-control-allow-headers');
    for (const header of headers) expect(allowed).toContain(header.toLowerCase());
  }

  thenTheExposedHeadersInclude(...headers: readonly string[]): void {
    const exposed = this.headerList('access-control-expose-headers');
    for (const header of headers) expect(exposed).toContain(header.toLowerCase());
  }

  thenTheBodyIs(expected: unknown): void {
    expect(this.last().body).toEqual(expected);
  }

  private withOrigin(call: request.Test): request.Test {
    return this.origin === undefined ? call : call.set('Origin', this.origin);
  }

  private headerList(name: string): string[] {
    const raw = this.last().headers[name];
    if (typeof raw !== 'string') return [];
    return raw
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.length > 0);
  }
}
