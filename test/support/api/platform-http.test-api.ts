import { expect } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type request from 'supertest';
import { createTestApp } from '../test-app.js';
import {
  contractChecker,
  HttpTestApi,
  type ContractChecker,
  type ContractRoute,
} from './http.test-api.js';

const PROBLEM_JSON = /^application\/problem\+json/;
const URN_UUID = /^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A field an error names, with its rule. */
interface FieldError {
  readonly pointer: string;
  readonly code: string;
}

/** How the API starts: what the health probe answers and the rate limits per minute (SEC-API-04). */
export interface PlatformOptions {
  /** Default: the database is available. */
  readonly databaseAvailable?: boolean;
  /** The strict limit of `/v1/auth/*`. Default: the one of the configuration. */
  readonly authLimit?: number;
  /** The limit of every route. Default: the one of the configuration. */
  readonly globalLimit?: number;
}

/**
 * What every route of the real API shares, over HTTP and without a database (D-231, ESTRATEGIA-PRUEBAS §5.1):
 * the health check (RF-92), the docs (TEC-05), the rate limits (SEC-API-04) and the global pipeline (validation,
 * body limit, Problem Details, security headers). The pipeline is reached through routes that exist only in the
 * tests (`/__probe/*`).
 *
 * `given…` queues the requests sent before and returns this API; a single `when…` runs the queue and sends the
 * request (or the burst) of the test; `then…` checks the status, the body, the headers and, where the test says
 * so, that the answer meets the contract. It hides `createTestApp`, `supertest` and the contract checker.
 */
export class PlatformHttpTestApi extends HttpTestApi {
  private route: ContractRoute | undefined;

  private constructor(app: NestExpressApplication, contract: ContractChecker) {
    super(app, undefined, contract);
  }

  static async start(options: PlatformOptions = {}): Promise<PlatformHttpTestApi> {
    const env: Record<string, string> = {};
    if (options.authLimit !== undefined) env['THROTTLE_AUTH_LIMIT'] = String(options.authLimit);
    if (options.globalLimit !== undefined) env['THROTTLE_LIMIT'] = String(options.globalLimit);
    const app = await createTestApp({
      databaseAvailable: options.databaseAvailable ?? true,
      env,
    });
    return new PlatformHttpTestApi(app, await contractChecker());
  }

  /** Someone already tried to sign in `times` times, with an empty body. */
  givenSignInAttempts(times: number): this {
    return this.arrange(async () => {
      for (let attempt = 0; attempt < times; attempt++) await this.signIn('/v1/auth/login');
    });
  }

  /** Someone already tried to sign in until the strict limit answered 429. */
  givenTheSignInLimitWasReached(): this {
    return this.arrange(async () => {
      for (let attempt = 0; attempt < 100; attempt++) {
        if ((await this.signIn('/v1/auth/login')).status === 429) return;
      }
      throw new Error('the limit of /v1/auth/* never answered 429');
    });
  }

  /** The health was already checked `times` times. */
  givenHealthChecks(times: number): this {
    return this.arrange(async () => {
      for (let check = 0; check < times; check++) await this.server().get('/health');
    });
  }

  async whenTheHealthIsChecked(): Promise<void> {
    await this.whenTheRouteIsCalled('/health');
    this.route = ['get', '/health'];
  }

  /** Checks the health `times` times at once. */
  async whenTheHealthIsCheckedAtOnce(times: number): Promise<void> {
    await this.arranged();
    this.answers = await Promise.all(
      Array.from({ length: times }, () => this.server().get('/health')),
    );
  }

  async whenTheApiDocumentIsRequested(): Promise<void> {
    await this.whenTheRouteIsCalled('/docs-json');
  }

  async whenTheDocsPageIsRequested(): Promise<void> {
    await this.whenTheRouteIsCalled('/docs/');
  }

  /** Asks for the docs page, then for a route of the API, to compare what each allows. */
  async whenTheDocsPageAndARouteOfTheApiAreRequested(): Promise<void> {
    await this.arranged();
    this.answers = [await this.server().get('/docs/'), await this.server().get('/health')];
  }

  /** `GET path`, with the headers a client sends. */
  async whenTheRouteIsCalled(
    path: string,
    headers: Readonly<Record<string, string>> = {},
  ): Promise<void> {
    await this.arranged();
    this.answers = [await this.server().get(path).set(headers)];
    this.route = undefined;
  }

  /** `GET path` twice, one request after the other. */
  async whenTheRouteIsCalledTwice(path: string): Promise<void> {
    await this.arranged();
    this.answers = [await this.server().get(path), await this.server().get(path)];
    this.route = undefined;
  }

  /** Someone tries to sign in with an empty body. */
  async whenSomeoneTriesToSignIn(): Promise<void> {
    await this.arranged();
    this.answers = [await this.signIn('/v1/auth/login')];
    this.route = ['post', '/v1/auth/login'];
  }

  /** Someone tries `times` times to sign in, with the path in upper case (`/V1/AUTH/login`). */
  async whenSomeoneTriesToSignInWithTheUpperCasePath(times: number): Promise<void> {
    await this.arranged();
    this.answers = [];
    for (let attempt = 0; attempt < times; attempt++) {
      this.answers.push(await this.signIn('/V1/AUTH/login'));
    }
    this.route = undefined;
  }

  /** `POST /__probe/echo` with a JSON body. */
  async whenTheProbeReceives(body: object): Promise<void> {
    await this.arranged();
    this.answers = [await this.server().post('/__probe/echo').send(body)];
    this.route = undefined;
  }

  /** `POST /__probe/echo` with this text as the JSON body. */
  async whenTheProbeReceivesTheJsonText(text: string): Promise<void> {
    await this.arranged();
    this.answers = [
      await this.server().post('/__probe/echo').set('Content-Type', 'application/json').send(text),
    ];
    this.route = undefined;
  }

  /** Each answer, in order, had this status. */
  thenTheAnswersAre(statuses: readonly number[]): void {
    expect(this.answers.map((answer) => answer.status)).toEqual(statuses);
  }

  /** An error that honours `problem.schema.json` and the media type of RFC 9457, with its status and code. */
  thenTheAnswerIsAProblem(status: number, code: string): void {
    const answer = this.last();
    expect(answer.status).toBe(status);
    expect(answer.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(this.contract.problemErrors(answer.body)).toEqual([]);
    expect((answer.body as { code: string }).code).toBe(code);
  }

  /** The answer meets `docs/contracts/openapi.yaml` for the route of the `when…`. */
  thenItMeetsTheContract(): void {
    if (this.route === undefined)
      throw new Error('the route of the request is not in the contract');
    this.checked(this.last(), this.route);
  }

  thenTheBodyIs(body: unknown): void {
    expect(this.last().body).toEqual(body);
  }

  /** The body never shows any of these texts (a string as is, a pattern as a pattern). */
  thenTheBodyNeverShows(...texts: readonly (string | RegExp)[]): void {
    const body = JSON.stringify(this.last().body);
    for (const text of texts) {
      if (typeof text === 'string') expect(body).not.toContain(text);
      else expect(body).not.toMatch(text);
    }
  }

  thenTheErrorsAre(errors: readonly FieldError[]): void {
    expect((this.last().body as { errors: unknown }).errors).toEqual(errors);
  }

  /** The error names at least these fields with their rules. */
  thenTheErrorsInclude(...errors: readonly FieldError[]): void {
    expect((this.last().body as { errors: unknown[] }).errors).toEqual(
      expect.arrayContaining([...errors]),
    );
  }

  thenTheInstanceIsACorrelationId(): void {
    expect((this.last().body as { instance: string }).instance).toMatch(URN_UUID);
  }

  thenEachAnswerHasItsOwnInstance(): void {
    const [first, second] = this.answers.map(
      (answer) => (answer.body as { instance: string }).instance,
    );
    expect(first).not.toBe(second);
  }

  thenTheTypeIs(type: string): void {
    expect((this.last().body as { type: string }).type).toBe(type);
  }

  /** The `WWW-Authenticate` challenge of a 401. */
  thenTheChallengeIs(challenge: string): void {
    expect(this.last().headers['www-authenticate']).toBe(challenge);
  }

  thenItSaysWhenToRetry(): void {
    expect(Number(this.last().headers['retry-after'])).toBeGreaterThanOrEqual(1);
  }

  /** The OpenAPI 3.1 document served lists every route of the contract, and only those. */
  thenTheDocumentHasEveryRouteOfTheContract(): void {
    const document = this.last().body as { openapi: string; paths: Record<string, unknown> };
    expect(document.openapi).toBe('3.1.0');
    expect(Object.keys(document.paths).sort()).toEqual([...this.contract.paths].sort());
  }

  thenTheAnswerIsAPage(): void {
    expect(this.last().headers['content-type']).toMatch(/text\/html/);
  }

  /** Of {@link whenTheDocsPageAndARouteOfTheApiAreRequested}: only the docs page allows inline scripts. */
  thenOnlyTheDocsAllowInlineScripts(): void {
    const [docs, api] = this.answers;
    expect(docs?.headers['content-security-policy']).toContain("script-src 'self' 'unsafe-inline'");
    expect(api?.headers['content-security-policy']).toContain("script-src 'self';");
  }

  /** The helmet headers are sent and the framework is not named. */
  thenTheSecurityHeadersAreSent(): void {
    const { headers } = this.last();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['strict-transport-security']).toBeDefined();
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['x-powered-by']).toBeUndefined();
  }

  thenNoOtherOriginIsAllowed(): void {
    expect(this.last().headers['access-control-allow-origin']).toBeUndefined();
  }

  private async signIn(path: string): Promise<request.Response> {
    return this.server().post(path).send({});
  }
}
