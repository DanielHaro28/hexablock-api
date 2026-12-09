import { expect } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { Argon2PasswordHasher } from '../../../src/modules/auth/infrastructure/argon2-password-hasher.js';
import type { PrismaClient } from '../../../src/prisma/generated/client.js';
import { createContractChecker } from '../contract.js';
import type { LevelJson } from '../mothers/level.mother.js';
import { UserMother } from '../mothers/user.mother.js';
import { createTestApp } from '../test-app.js';
import { createTestPrisma, truncateAll } from '../test-database.js';

/** The first administrator: in the API it comes from the seed (SEC-API-05). */
const ADMIN = { email: 'admin@example.com', password: 'an administrator passphrase' };

/** A route of the contract, to check the answer against it. */
type ContractRoute = readonly ['get' | 'post' | 'put', string];

/** What a page of `GET /v1/levels` holds. */
interface LevelPage {
  readonly levels: LevelJson[];
  readonly nextCursor: string;
}

/** An error answer: its code and the fields it names. */
interface ProblemBody {
  readonly code: string;
  readonly errors?: { pointer: string; code: string }[];
}

const OPAQUE_CURSOR = /^[A-Za-z0-9_-]+$/;

let contract: ReturnType<typeof createContractChecker> | undefined;

/** The checker of the contract, built once for every test of the file. */
function contractChecker(): ReturnType<typeof createContractChecker> {
  contract ??= createContractChecker();
  return contract;
}

/**
 * The levels as the real API serves them, over HTTP and PostgreSQL (LVL-01, LVL-02, D-231,
 * ESTRATEGIA-PRUEBAS §5.1): the public download (`GET /v1/levels`) and what the administrator publishes
 * (`POST /v1/levels`, `PUT /v1/levels/{id}`).
 *
 * `given…` queues what happened before (levels in the database, a download already made, a level already
 * published) and returns this API; a single `when…` runs the queue and sends one request; `then…` checks the
 * status, the body, that the answer meets the contract, and what the database keeps. It hides `createTestApp`,
 * `supertest`, the database and the tokens: the administrator is created like the seed does, and the player
 * registers like the app does.
 */
export class LevelsHttpTestApi {
  private readonly arrangement: (() => Promise<void>)[] = [];
  private readonly tokens = new Map<'admin' | 'player', string>();
  private earlier: { readonly query: string; readonly cursor: string } | undefined;
  private answer: request.Response | undefined;
  private route: ContractRoute | undefined;
  private pages: LevelPage[] = [];

  private constructor(
    private readonly app: NestExpressApplication,
    private readonly prisma: PrismaClient,
    private readonly contract: Awaited<ReturnType<typeof createContractChecker>>,
  ) {}

  /** Starts the API on an empty database. Close it with {@link close}. */
  static async start(): Promise<LevelsHttpTestApi> {
    const prisma = createTestPrisma();
    await truncateAll(prisma);
    const app = await createTestApp({
      database: true,
      env: { THROTTLE_AUTH_LIMIT: '1000', THROTTLE_LIMIT: '1000' },
    });
    return new LevelsHttpTestApi(app, prisma, await contractChecker());
  }

  async close(): Promise<void> {
    await this.app.close();
    await this.prisma.$disconnect();
  }

  /** The levels are already in the database, in the order given. */
  givenThePublishedLevels(...levels: readonly LevelJson[]): this {
    for (const level of levels) {
      this.arrangement.push(async () => {
        await this.prisma.level.create({
          data: {
            id: level['id'] as string,
            gameId: level['gameId'] as string,
            topology: level['topology'] as string,
            order: level['order'] as number,
            version: level['version'] as number,
            data: level as object,
          },
        });
      });
    }
    return this;
  }

  /** The stored level with the id of `level` changes to it in the database. */
  givenTheLevelChangedTo(level: LevelJson): this {
    this.arrangement.push(async () => {
      await this.prisma.level.update({
        where: { id: level['id'] as string },
        data: { version: level['version'] as number, data: level as object },
      });
    });
    return this;
  }

  /** The app already downloaded the levels of `query` and kept the cursor it got. */
  givenTheAppDownloaded(query: string): this {
    this.arrangement.push(async () => {
      const response = await request(this.app.getHttpServer()).get(`/v1/levels?${query}`);
      this.check(response, ['get', '/v1/levels']);
      this.earlier = { query, cursor: (response.body as LevelPage).nextCursor };
    });
    return this;
  }

  /** The administrator already published the level through the API. */
  givenTheAdministratorPublished(level: LevelJson): this {
    this.arrangement.push(async () => {
      const response = await this.send('post', '/v1/levels', level, 'admin');
      this.check(response, ['post', '/v1/levels']);
    });
    return this;
  }

  async whenTheLevelsAreDownloaded(query: string): Promise<void> {
    await this.arranged();
    this.answer = await request(this.app.getHttpServer()).get(`/v1/levels?${query}`);
    this.route = ['get', '/v1/levels'];
  }

  /** The app downloads the same levels again, from the cursor of {@link givenTheAppDownloaded}. */
  async whenTheAppDownloadsAgain(): Promise<void> {
    await this.arranged();
    await this.whenTheLevelsAreDownloaded(this.sinceTheCursor());
  }

  /** Downloads `count` pages, each from the cursor of the one before. */
  async whenThePagesAreFollowed(query: string, count: number): Promise<void> {
    await this.arranged();
    let cursor: string | undefined;
    for (let page = 0; page < count; page++) {
      const response = await request(this.app.getHttpServer()).get(
        `/v1/levels?${query}${cursor === undefined ? '' : `&cursor=${cursor}`}`,
      );
      this.check(response, ['get', '/v1/levels']);
      this.pages.push(response.body as LevelPage);
      cursor = (response.body as LevelPage).nextCursor;
    }
  }

  async whenTheAdministratorPublishes(level: object): Promise<void> {
    await this.publish(level, 'admin');
  }

  async whenAPlayerPublishes(level: object): Promise<void> {
    await this.publish(level, 'player');
  }

  async whenSomeonePublishesWithoutAToken(level: object): Promise<void> {
    await this.publish(level);
  }

  async whenTheAdministratorUpdates(id: string, level: object): Promise<void> {
    await this.update(id, level, 'admin');
  }

  async whenAPlayerUpdates(id: string, level: object): Promise<void> {
    await this.update(id, level, 'player');
  }

  async whenSomeoneUpdatesWithoutAToken(id: string, level: object): Promise<void> {
    await this.update(id, level);
  }

  /** `DELETE /v1/levels/{id}`: the contract has no such route. */
  async whenSomeoneDeletes(id: string): Promise<void> {
    await this.delete(id);
  }

  async whenTheAdministratorDeletes(id: string): Promise<void> {
    await this.delete(id, 'admin');
  }

  thenTheAnswerIs(status: number): void {
    expect(this.response().status).toBe(status);
  }

  thenTheProblemIs(status: number, code: string): void {
    const response = this.response();
    expect(response.status).toBe(status);
    expect((response.body as ProblemBody).code).toBe(code);
  }

  /** The error names the field with its rule, among others. */
  thenTheErrorsInclude(error: { pointer: string; code: string }): void {
    expect((this.response().body as ProblemBody).errors).toContainEqual(error);
  }

  thenTheErrorsAre(errors: readonly { pointer: string; code: string }[]): void {
    expect((this.response().body as ProblemBody).errors).toEqual(errors);
  }

  /** One of the fields the error names is `pointer`. */
  thenTheErrorNamesTheField(pointer: string): void {
    const errors = (this.response().body as ProblemBody).errors ?? [];
    expect(errors.map((error) => error.pointer)).toContain(pointer);
  }

  thenTheAnswerNeverShows(text: string): void {
    expect(this.response().text).not.toContain(text);
  }

  /** The body is the level itself. */
  thenTheAnswerIsTheLevel(level: LevelJson): void {
    expect(this.response().body).toEqual(level);
  }

  thenTheLocationIs(location: string): void {
    expect(this.response().headers['location']).toBe(location);
  }

  thenTheDownloadIs(levels: readonly LevelJson[]): void {
    expect(this.page().levels).toEqual(levels);
  }

  thenTheDownloadedIdsAre(ids: readonly string[]): void {
    expect(this.page().levels.map((level) => level['id'])).toEqual(ids);
  }

  thenTheDownloadHolds(count: number): void {
    expect(this.page().levels).toHaveLength(count);
  }

  thenTheFirstLevelShows(expected: Record<string, unknown>): void {
    expect(this.page().levels[0]).toMatchObject(expected);
  }

  /** The first level carries the solution, so the app can validate it (RN-COM-76). */
  thenTheFirstLevelCarriesItsSolution(): void {
    expect(this.page().levels[0]?.['variant']).toHaveProperty('solution');
  }

  thenTheCursorIsOpaque(): void {
    expect(this.page().nextCursor).toMatch(OPAQUE_CURSOR);
  }

  thenTheCursorIsTheSameAsBefore(): void {
    expect(this.page().nextCursor).toBe(this.earlier?.cursor);
  }

  thenTheCursorChanged(): void {
    expect(this.page().nextCursor).not.toBe(this.earlier?.cursor);
  }

  /** The ids each page of {@link whenThePagesAreFollowed} delivered, in order. */
  thenThePagesDelivered(...ids: readonly (readonly string[])[]): void {
    expect(this.pages.map((page) => page.levels.map((level) => level['id']))).toEqual(ids);
  }

  /** What the app gets now if it downloads again from the cursor of {@link givenTheAppDownloaded}. */
  async thenDownloadingAgainDelivers(levels: readonly LevelJson[]): Promise<void> {
    const response = await request(this.app.getHttpServer()).get(
      `/v1/levels?${this.sinceTheCursor()}`,
    );
    expect((response.body as LevelPage).levels).toEqual(levels);
  }

  async thenTheStoredLevelsAre(count: number): Promise<void> {
    expect(await this.prisma.level.count()).toBe(count);
  }

  async thenTheStoredVersionIs(id: string, version: number): Promise<void> {
    expect((await this.prisma.level.findUniqueOrThrow({ where: { id } })).version).toBe(version);
  }

  /** The answer of the `when…`, checked against the contract when the route is in it. */
  private response(): request.Response {
    if (this.answer === undefined) throw new Error('no request was sent');
    if (this.route !== undefined) this.check(this.answer, this.route);
    return this.answer;
  }

  private sinceTheCursor(): string {
    if (this.earlier === undefined) throw new Error('the app has not downloaded before');
    return `${this.earlier.query}&cursor=${this.earlier.cursor}`;
  }

  private page(): LevelPage {
    return this.response().body as LevelPage;
  }

  private check(response: request.Response, [method, path]: ContractRoute): void {
    expect(
      this.contract.check(method, path, {
        status: response.status,
        headers: response.headers,
        body: response.body,
      }),
    ).toEqual([]);
  }

  private async publish(level: object, caller?: 'admin' | 'player'): Promise<void> {
    await this.arranged();
    this.answer = await this.send('post', '/v1/levels', level, caller);
    this.route = ['post', '/v1/levels'];
  }

  private async update(id: string, level: object, caller?: 'admin' | 'player'): Promise<void> {
    await this.arranged();
    this.answer = await this.send('put', `/v1/levels/${id}`, level, caller);
    this.route = ['put', '/v1/levels/{id}'];
  }

  private async delete(id: string, caller?: 'admin' | 'player'): Promise<void> {
    await this.arranged();
    const call = request(this.app.getHttpServer()).delete(`/v1/levels/${id}`);
    this.answer = await (caller === undefined
      ? call
      : call.set('Authorization', `Bearer ${await this.tokenOf(caller)}`));
    this.route = undefined;
  }

  private async send(
    method: 'post' | 'put',
    path: string,
    body: object,
    caller?: 'admin' | 'player',
  ): Promise<request.Response> {
    const call = request(this.app.getHttpServer())[method](path);
    const authorized =
      caller === undefined
        ? call
        : call.set('Authorization', `Bearer ${await this.tokenOf(caller)}`);
    return authorized.send(body);
  }

  /** The token of the caller: the administrator is created like the seed does, the player registers. */
  private async tokenOf(caller: 'admin' | 'player'): Promise<string> {
    const known = this.tokens.get(caller);
    if (known !== undefined) return known;
    const server = this.app.getHttpServer();
    if (caller === 'admin') {
      await this.prisma.user.create({
        data: {
          email: ADMIN.email,
          displayName: 'Admin',
          role: 'ADMIN',
          passwordHash: await new Argon2PasswordHasher().hash(ADMIN.password),
        },
      });
    } else {
      await request(server).post('/v1/auth/register').send(UserMother.account()).expect(201);
    }
    const credentials = caller === 'admin' ? ADMIN : UserMother.credentials();
    const response = await request(server).post('/v1/auth/login').send(credentials).expect(200);
    const token = (response.body as { accessToken: string }).accessToken;
    this.tokens.set(caller, token);
    return token;
  }

  private async arranged(): Promise<void> {
    for (const step of this.arrangement.splice(0)) await step();
  }
}
