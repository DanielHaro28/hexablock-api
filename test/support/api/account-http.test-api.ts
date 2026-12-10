import { expect } from '@jest/globals';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { AuthenticatedUser } from '../../../src/modules/auth/application/token-verifier.js';
import type { PrismaClient } from '../../../src/prisma/generated/client.js';
import { createContractChecker } from '../contract.js';
import { createTestApp, type TestAppOptions } from '../test-app.js';
import { createTestPrisma, truncateAll } from '../test-database.js';
import { UserMother } from '../mothers/user.mother.js';

/** The secret `createTestApp` signs with, and another one. */
const SECRET = 'a-test-secret-with-more-than-32-bytes-0123456789';
const OTHER_SECRET = 'another-secret-with-more-than-32-bytes-9876543210';
/** An `exp` far in the future, for the tokens a test forges. */
const NEVER = 9_999_999_999;
const HIGH_LIMITS = { THROTTLE_AUTH_LIMIT: '1000', THROTTLE_LIMIT: '1000' };

type ContractChecker = Awaited<ReturnType<typeof createContractChecker>>;
type ContractPath = '/v1/auth/register' | '/v1/auth/login' | '/health';

interface ProblemBody {
  code: string;
  instance?: string;
  errors?: { pointer: string; code: string }[];
}

interface TokenPayload {
  sub: string;
  role: string;
  iat: number;
  exp: number;
}

function base64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/**
 * The accounts of the real API over HTTP (API-01, API-02, SEC-API-02 to 05, D-231): registration, login, the JWT
 * guard and the roles. It hides `createTestApp`, `supertest`, the `Authorization` header, the signing of tokens
 * and the database. `given…` registers, signs in or prepares a token; a single `when…` sends one request; `then…`
 * reads the answer, the token it carries and the stored accounts. Every answer of a route of the contract is
 * checked against `docs/contracts/openapi.yaml` when it arrives.
 */
export class AccountHttpTestApi {
  private answer: request.Response | undefined;
  private earlier: request.Response | undefined;
  private authorization: string | undefined;
  private token: string | undefined;

  private constructor(
    private readonly app: NestExpressApplication,
    private readonly contract: ContractChecker,
    private readonly prisma: PrismaClient | undefined,
  ) {}

  /** The API with PostgreSQL and limits high enough for any number of requests. Close it with {@link close}. */
  static start(): Promise<AccountHttpTestApi> {
    return AccountHttpTestApi.create({ database: true, env: HIGH_LIMITS });
  }

  /** The API with PostgreSQL and the real limits of the configuration (5 attempts per minute on auth). */
  static startWithTheRealLimits(): Promise<AccountHttpTestApi> {
    return AccountHttpTestApi.create({ database: true });
  }

  /** The API without a database, for the guard and the roles: only the global limit is raised. */
  static startWithoutDatabase(): Promise<AccountHttpTestApi> {
    return AccountHttpTestApi.create({ env: { THROTTLE_LIMIT: '1000' } });
  }

  private static async create(options: TestAppOptions): Promise<AccountHttpTestApi> {
    const prisma = options.database === true ? createTestPrisma() : undefined;
    if (prisma !== undefined) await truncateAll(prisma);
    const contract = await createContractChecker();
    return new AccountHttpTestApi(await createTestApp(options), contract, prisma);
  }

  /** Empties the database and forgets the answers and the token of the previous test. */
  async reset(): Promise<void> {
    if (this.prisma !== undefined) await truncateAll(this.prisma);
    this.answer = undefined;
    this.earlier = undefined;
    this.authorization = undefined;
    this.token = undefined;
  }

  async close(): Promise<void> {
    await this.app.close();
    await this.prisma?.$disconnect();
  }

  // given…

  async givenARegisteredAccount(account = UserMother.account()): Promise<this> {
    const response = await this.post('/v1/auth/register', account);
    expect(response.status).toBe(201);
    return this;
  }

  /** Sends five registrations that fail validation: cheap, and they still count for the limit. */
  async givenFiveRegistrationsThatFailValidation(): Promise<this> {
    for (let attempt = 1; attempt <= 5; attempt++) {
      expect((await this.post('/v1/auth/register', {})).status).toBe(400);
    }
    return this;
  }

  /** A login before the one of the test: its answer is kept, and its token is used if it succeeded. */
  async givenSomeoneSignedInWith(credentials: unknown): Promise<this> {
    this.earlier = await this.post('/v1/auth/login', credentials);
    const token = (this.earlier.body as { accessToken?: string }).accessToken;
    if (token !== undefined) this.useToken(token);
    return this;
  }

  /** A token signed with the secret of the API, valid for a minute. */
  givenAValidTokenOf(caller: AuthenticatedUser = UserMother.caller()): this {
    return this.useToken(this.sign(caller, 60));
  }

  givenAnExpiredToken(): this {
    return this.useToken(this.sign(UserMother.caller(), -10));
  }

  /** A valid token with the last character of the signature changed. */
  givenATokenWithAnAlteredSignature(): this {
    const token = this.sign(UserMother.caller(), 60);
    return this.useToken(token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A'));
  }

  /** A valid token of a user whose payload was rewritten to say ADMIN, with the original signature. */
  givenATokenAlteredToBecomeAnAdmin(): this {
    const [header = '', , signature = ''] = this.sign(UserMother.caller(), 60).split('.');
    const payload = base64url({ sub: 'user-1', role: 'ADMIN', exp: NEVER });
    return this.useToken(`${header}.${payload}.${signature}`);
  }

  givenAnUnsignedTokenWithTheAlgorithmNone(): this {
    const header = base64url({ alg: 'none', typ: 'JWT' });
    return this.useToken(`${header}.${base64url({ sub: 'user-1', role: 'ADMIN', exp: NEVER })}.`);
  }

  givenATokenSignedWithAnotherSecret(): this {
    const token = new JwtService({ secret: OTHER_SECRET }).sign(
      { sub: 'user-1', role: 'USER' },
      { expiresIn: 60 },
    );
    return this.useToken(token);
  }

  /** Sends the token of the test with the scheme in lower case (`bearer`). */
  givenTheSchemeInLowerCase(): this {
    this.authorization = `bearer ${this.token ?? ''}`;
    return this;
  }

  /** An `Authorization` header as it is, e.g. another scheme or an empty token. */
  givenTheAuthorizationHeader(authorization: string): this {
    this.authorization = authorization;
    this.token = undefined;
    return this;
  }

  // when…

  async whenSomeoneRegisters(body: unknown): Promise<void> {
    this.answer = await this.post('/v1/auth/register', body);
  }

  async whenSomeoneSignsIn(body: unknown): Promise<void> {
    this.answer = await this.post('/v1/auth/login', body);
  }

  /** `GET /__private/me`, a private route that answers who the guard says is calling. */
  async whenTheCallerAsksWhoTheyAre(): Promise<void> {
    this.answer = await this.withAuthorization(this.server().get('/__private/me'));
  }

  /** The same route, with a `userId` of another user in the query. */
  async whenTheCallerAsksWhoTheyAreNamingInTheQuery(userId: string): Promise<void> {
    this.answer = await this.withAuthorization(
      this.server().get(`/__private/me?userId=${encodeURIComponent(userId)}`),
    );
  }

  /** The same route, with the token in the query string instead of the header. */
  async whenTheCallerSendsTheTokenInTheQuery(): Promise<void> {
    this.answer = await this.server().get(`/__private/me?access_token=${this.token ?? ''}`);
  }

  /** `GET /__private/admin`, a route only for administrators. */
  async whenTheCallerOpensTheAdminRoute(): Promise<void> {
    this.answer = await this.withAuthorization(this.server().get('/__private/admin'));
  }

  async whenTheHealthIsChecked(): Promise<void> {
    this.answer = this.checked('get', '/health', await this.server().get('/health'));
  }

  async whenTheDocsAreOpened(): Promise<void> {
    this.answer = await this.server().get('/docs');
  }

  // then…

  thenTheAnswerIs(status: number): void {
    expect(this.last().status).toBe(status);
  }

  /** The body of a successful registration or login. */
  thenTheAnswerIsATokenFor(displayName: string): void {
    expect(this.last().body).toEqual({
      accessToken: expect.any(String) as unknown as string,
      tokenType: 'Bearer',
      expiresIn: 86_400,
      displayName,
    });
  }

  thenTheBodyHasOnlyTheFields(...fields: readonly string[]): void {
    expect(Object.keys(this.last().body as object).sort()).toEqual([...fields].sort());
  }

  /** The token of the answer is signed with HS256 and names the stored account of `email` and its role. */
  async thenTheTokenIsOf(email: string, role: string): Promise<void> {
    const stored = await this.database().user.findUniqueOrThrow({ where: { email } });
    expect(await this.payload()).toMatchObject({ sub: stored.id, role });
  }

  async thenTheTokenLasts(seconds: number): Promise<void> {
    const payload = await this.payload();
    expect(payload.exp - payload.iat).toBe(seconds);
  }

  thenTheProblemCodeIs(code: string): void {
    expect((this.last().body as ProblemBody).code).toBe(code);
  }

  thenTheAnswerIsAProblemDetails(): void {
    expect(this.last().headers['content-type']).toMatch(/^application\/problem\+json/);
  }

  /** `WWW-Authenticate: Bearer`, the header of a 401 without a token or with wrong credentials. */
  thenItAsksForABearerToken(): void {
    expect(this.last().headers['www-authenticate']).toBe('Bearer');
  }

  /** `Retry-After`, the header of a 429, says to wait one second or more. */
  thenItAsksToRetryAfterAtLeastOneSecond(): void {
    expect(Number(this.last().headers['retry-after'])).toBeGreaterThanOrEqual(1);
  }

  /** A 401 for a token that is not valid, which never says why and never repeats the token. */
  thenTheTokenIsRejectedWithoutSayingWhy(): void {
    const answer = this.last();
    expect(answer.status).toBe(401);
    expect(answer.headers['www-authenticate']).toBe('Bearer error="invalid_token"');
    expect((answer.body as ProblemBody).code).toBe('unauthorized');
    expect(answer.text).not.toContain((this.authorization ?? '').slice(7));
  }

  /** The field errors of a 400, all of them and in order. */
  thenTheFieldErrorsAre(...errors: readonly { pointer: string; code: string }[]): void {
    expect((this.last().body as ProblemBody).errors).toEqual(errors);
  }

  thenAFieldErrorIs(pointer: string, code: string): void {
    expect((this.last().body as ProblemBody).errors).toContainEqual({ pointer, code });
  }

  thenAFieldWithAnErrorIs(pointer: string): void {
    expect(this.pointers()).toContain(pointer);
  }

  thenTheFieldsWithErrorsAre(...pointers: readonly string[]): void {
    expect(new Set(this.pointers())).toEqual(new Set(pointers));
  }

  /** The text of the answer contains none of `texts`, exactly as written. */
  thenTheAnswerDoesNotShow(...texts: readonly string[]): void {
    for (const text of texts) expect(this.last().text).not.toContain(text);
  }

  /** The text of the answer does not contain `word` in any case. */
  thenTheAnswerNeverMentions(word: string): void {
    expect(this.last().text.toLowerCase()).not.toContain(word.toLowerCase());
  }

  /** Same status, same headers and same body as the earlier login; only `instance`, the id of the request, differs. */
  thenTheAnswerIsTheSameAsTheEarlierOne(): void {
    const answer = this.last();
    const earlier = this.earlier as request.Response;
    expect(answer.status).toBe(earlier.status);
    expect(answer.headers['www-authenticate']).toBe(earlier.headers['www-authenticate']);
    expect(answer.headers['content-type']).toBe(earlier.headers['content-type']);
    const strip = (body: ProblemBody) => ({ ...body, instance: undefined });
    expect(strip(answer.body as ProblemBody)).toEqual(strip(earlier.body as ProblemBody));
  }

  thenTheCallerIs(caller: AuthenticatedUser): void {
    expect(this.last().body).toEqual(caller);
  }

  thenTheCallerHasTheRole(role: string): void {
    expect((this.last().body as { role: string }).role).toBe(role);
  }

  async thenThereAreAccounts(count: number): Promise<void> {
    expect(await this.database().user.count()).toBe(count);
  }

  /** The only stored account has this email and this role. */
  async thenTheStoredAccountHas(email: string, role: string): Promise<void> {
    const stored = await this.database().user.findFirstOrThrow();
    expect(stored.email).toBe(email);
    expect(stored.role).toBe(role);
  }

  /** The stored hash of `email` is argon2id and does not contain the password. */
  async thenTheStoredHashIsArgon2idWithout(email: string, password: string): Promise<void> {
    const stored = await this.database().user.findUniqueOrThrow({ where: { email } });
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
    expect(stored.passwordHash).not.toContain(password);
  }

  // helpers

  private server() {
    return request(this.app.getHttpServer());
  }

  /** A `POST`, with the `Authorization` header of the test if it has one (H-09). */
  private async post(path: ContractPath, body: unknown): Promise<request.Response> {
    return this.checked(
      'post',
      path,
      await this.withAuthorization(this.server().post(path)).send(body as object),
    );
  }

  /** Checks the answer against the contract and returns it. */
  private checked(
    method: 'get' | 'post',
    path: ContractPath,
    response: request.Response,
  ): request.Response {
    expect(
      this.contract.check(method, path, {
        status: response.status,
        headers: response.headers,
        body: response.body,
      }),
    ).toEqual([]);
    return response;
  }

  private withAuthorization(call: request.Test): request.Test {
    return this.authorization === undefined ? call : call.set('Authorization', this.authorization);
  }

  private sign({ userId, role }: AuthenticatedUser, expiresIn: number): string {
    return new JwtService({ secret: SECRET }).sign(
      { sub: userId, role },
      { algorithm: 'HS256', expiresIn },
    );
  }

  private useToken(token: string): this {
    this.token = token;
    this.authorization = `Bearer ${token}`;
    return this;
  }

  private payload(): Promise<TokenPayload> {
    const token = (this.last().body as { accessToken: string }).accessToken;
    return new JwtService({ secret: SECRET }).verifyAsync<TokenPayload>(token, {
      algorithms: ['HS256'],
    });
  }

  private pointers(): string[] {
    return ((this.last().body as ProblemBody).errors ?? []).map((error) => error.pointer);
  }

  private last(): request.Response {
    expect(this.answer).toBeDefined();
    return this.answer as request.Response;
  }

  private database(): PrismaClient {
    if (this.prisma === undefined) throw new Error('This AccountHttpTestApi has no database');
    return this.prisma;
  }
}
