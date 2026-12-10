import { expect } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type request from 'supertest';
import { Argon2PasswordHasher } from '../../../src/modules/auth/infrastructure/argon2-password-hasher.js';
import type { PrismaClient } from '../../../src/prisma/generated/client.js';
import type { LevelJson } from '../mothers/level.mother.js';
import { UserMother } from '../mothers/user.mother.js';
import { createTestApp } from '../test-app.js';
import {
  contractChecker,
  emptyDatabase,
  HIGH_LIMITS,
  HttpTestApi,
  type ContractChecker,
  type ContractRoute,
} from './http.test-api.js';

/** The first administrator: in the API it comes from the seed (SEC-API-05). */
const ADMIN = { email: 'admin@example.com', password: 'an administrator passphrase' };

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
export class LevelsHttpTestApi extends HttpTestApi<PrismaClient> {
  private readonly tokens = new Map<'admin' | 'player', string>();
  private earlier: { readonly query: string; readonly cursor: string } | undefined;
  private route: ContractRoute | undefined;
  private pages: LevelPage[] = [];

  private constructor(
    app: NestExpressApplication,
    prisma: PrismaClient,
    contract: ContractChecker,
  ) {
    super(app, prisma, contract);
  }

  /** Starts the API on an empty database. Close it with {@link close}. */
  static async start(): Promise<LevelsHttpTestApi> {
    const prisma = await emptyDatabase();
    const app = await createTestApp({ database: true, env: HIGH_LIMITS });
    return new LevelsHttpTestApi(app, prisma, await contractChecker());
  }

  /** The levels are already in the database, in the order given. */
  givenThePublishedLevels(...levels: readonly LevelJson[]): this {
    for (const level of levels) {
      this.arrange(async () => {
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
    return this.arrange(async () => {
      await this.prisma.level.update({
        where: { id: level['id'] as string },
        data: { version: level['version'] as number, data: level as object },
      });
    });
  }

  /** The app already downloaded the levels of `query` and kept the cursor it got. */
  givenTheAppDownloaded(query: string): this {
    return this.arrange(async () => {
      const response = await this.server().get(`/v1/levels?${query}`);
      this.checked(response, ['get', '/v1/levels']);
      this.earlier = { query, cursor: (response.body as LevelPage).nextCursor };
    });
  }

  /** The administrator already published the level through the API. */
  givenTheAdministratorPublished(level: LevelJson): this {
    return this.arrange(async () => {
      this.checked(await this.send('post', '/v1/levels', level, 'admin'), ['post', '/v1/levels']);
    });
  }

  async whenTheLevelsAreDownloaded(query: string): Promise<void> {
    await this.arranged();
    this.answers = [await this.server().get(`/v1/levels?${query}`)];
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
      const response = await this.server().get(
        `/v1/levels?${query}${cursor === undefined ? '' : `&cursor=${cursor}`}`,
      );
      this.checked(response, ['get', '/v1/levels']);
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

  /** The error names the field with its rule, among others. */
  thenTheErrorsInclude(error: { pointer: string; code: string }): void {
    expect((this.last().body as ProblemBody).errors).toContainEqual(error);
  }

  thenTheErrorsAre(errors: readonly { pointer: string; code: string }[]): void {
    expect((this.last().body as ProblemBody).errors).toEqual(errors);
  }

  /** One of the fields the error names is `pointer`. */
  thenTheErrorNamesTheField(pointer: string): void {
    const errors = (this.last().body as ProblemBody).errors ?? [];
    expect(errors.map((error) => error.pointer)).toContain(pointer);
  }

  thenTheAnswerNeverShows(text: string): void {
    expect(this.last().text).not.toContain(text);
  }

  /** The body is the level itself. */
  thenTheAnswerIsTheLevel(level: LevelJson): void {
    expect(this.last().body).toEqual(level);
  }

  thenTheLocationIs(location: string): void {
    expect(this.last().headers['location']).toBe(location);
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
    const response = await this.server().get(`/v1/levels?${this.sinceTheCursor()}`);
    expect((response.body as LevelPage).levels).toEqual(levels);
  }

  async thenTheStoredLevelsAre(count: number): Promise<void> {
    expect(await this.prisma.level.count()).toBe(count);
  }

  async thenTheStoredVersionIs(id: string, version: number): Promise<void> {
    expect((await this.prisma.level.findUniqueOrThrow({ where: { id } })).version).toBe(version);
  }

  /** The answer of the `when…`, checked against the contract when the route is in it. */
  protected override last(): request.Response {
    const answer = super.last();
    return this.route === undefined ? answer : this.checked(answer, this.route);
  }

  private sinceTheCursor(): string {
    if (this.earlier === undefined) throw new Error('the app has not downloaded before');
    return `${this.earlier.query}&cursor=${this.earlier.cursor}`;
  }

  private page(): LevelPage {
    return this.last().body as LevelPage;
  }

  private async publish(level: object, caller?: 'admin' | 'player'): Promise<void> {
    await this.arranged();
    this.answers = [await this.send('post', '/v1/levels', level, caller)];
    this.route = ['post', '/v1/levels'];
  }

  private async update(id: string, level: object, caller?: 'admin' | 'player'): Promise<void> {
    await this.arranged();
    this.answers = [await this.send('put', `/v1/levels/${id}`, level, caller)];
    this.route = ['put', '/v1/levels/{id}'];
  }

  private async delete(id: string, caller?: 'admin' | 'player'): Promise<void> {
    await this.arranged();
    const token = await this.tokenOf(caller);
    this.answers = [await this.withToken(this.server().delete(`/v1/levels/${id}`), token)];
    this.route = undefined;
  }

  private async send(
    method: 'post' | 'put',
    path: string,
    body: object,
    caller?: 'admin' | 'player',
  ): Promise<request.Response> {
    const token = await this.tokenOf(caller);
    return this.withToken(this.server()[method](path), token).send(body);
  }

  /** The token of the caller, if any: the administrator is created like the seed does, the player registers. */
  private async tokenOf(caller: 'admin' | 'player' | undefined): Promise<string | undefined> {
    if (caller === undefined) return undefined;
    const known = this.tokens.get(caller);
    if (known !== undefined) return known;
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
      await this.server().post('/v1/auth/register').send(UserMother.account()).expect(201);
    }
    const credentials = caller === 'admin' ? ADMIN : UserMother.credentials();
    const response = await this.server().post('/v1/auth/login').send(credentials).expect(200);
    const token = (response.body as { accessToken: string }).accessToken;
    this.tokens.set(caller, token);
    return token;
  }
}
