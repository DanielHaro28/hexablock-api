import { expect } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { RegisterInput } from '../../../src/modules/auth/application/register-user.use-case.js';
import type { GameProgress, LevelsSection } from '../../../src/modules/progress/domain/progress.js';
import type { Prisma, PrismaClient } from '../../../src/prisma/generated/client.js';
import { createContractChecker } from '../contract.js';
import { createTestApp } from '../test-app.js';
import { createTestPrisma, truncateAll } from '../test-database.js';

type ContractChecker = Awaited<ReturnType<typeof createContractChecker>>;

/** A user the test registered: its id in the database and the token of its registration. */
interface Registered {
  readonly id: string;
  readonly token: string;
}

/** The variant of a level by the prefix of its id (`fit-hex-001` is Hexa Fit). */
const GAME_BY_PREFIX: Readonly<Record<string, string>> = {
  fit: 'hexa-fit',
  sort: 'hexa-sort',
};

/**
 * The progress of the users through the real API, over HTTP and PostgreSQL (API-03, RN-COM-90, SEC-API-01, D-231).
 * It hides `createTestApp`, `supertest`, the tokens and the database. `given…` registers users, publishes levels,
 * stores progress or runs an earlier sync; a single `when…` reads or syncs; `then…` reads the answer, the progress
 * read back with `GET /v1/me/progress` and the stored rows. A user is named by its account (`UserMother`). Every
 * answer of `GET /v1/me/progress` and `PUT /v1/me/progress/{gameId}` is checked against the contract.
 */
export class ProgressHttpTestApi {
  private readonly users = new Map<string, Registered>();
  private answers: request.Response[] = [];

  private constructor(
    private readonly app: NestExpressApplication,
    private readonly contract: ContractChecker,
    private readonly prisma: PrismaClient,
  ) {}

  /**
   * The API with PostgreSQL and limits high enough for any number of requests. `env` overrides more of the
   * environment, e.g. a low `SCORE_CAP_HEXA_LINES`. Close it with {@link close}.
   */
  static async start(env: Readonly<Record<string, string>> = {}): Promise<ProgressHttpTestApi> {
    const prisma = createTestPrisma();
    await truncateAll(prisma);
    const contract = await createContractChecker();
    const app = await createTestApp({
      database: true,
      env: { THROTTLE_AUTH_LIMIT: '1000', THROTTLE_LIMIT: '1000', ...env },
    });
    return new ProgressHttpTestApi(app, contract, prisma);
  }

  /** The body a device sends for `progress`: only its sections. */
  static bodyOf(progress: GameProgress): { sections: GameProgress['sections'] } {
    return { sections: progress.sections };
  }

  /** Empties the database and forgets the users and the answers of the previous test. */
  async reset(): Promise<void> {
    await truncateAll(this.prisma);
    this.users.clear();
    this.answers = [];
  }

  async close(): Promise<void> {
    await this.app.close();
    await this.prisma.$disconnect();
  }

  // given…

  /** Registers each account through `POST /v1/auth/register`. */
  async givenTheUsers(...accounts: readonly RegisterInput[]): Promise<this> {
    for (const account of accounts) {
      const response = await this.server().post('/v1/auth/register').send(account);
      expect(response.status).toBe(201);
      const user = await this.prisma.user.findUniqueOrThrow({ where: { email: account.email } });
      const token = (response.body as { accessToken: string }).accessToken;
      this.users.set(account.email, { id: user.id, token });
    }
    return this;
  }

  /** Publishes levels in the catalog; the variant and the topology come from the id (`fit-square-001`). */
  async givenThePublishedLevels(...ids: readonly string[]): Promise<this> {
    await this.prisma.level.createMany({
      data: ids.map((id) => {
        const [prefix = '', topology = ''] = id.split('-');
        return {
          id,
          gameId: GAME_BY_PREFIX[prefix] ?? prefix,
          topology,
          order: 1,
          version: 1,
          data: { id },
        };
      }),
    });
    return this;
  }

  /** Stores progress of the user straight in the database, without a sync. */
  async givenTheStoredProgressOf(
    user: RegisterInput,
    ...games: readonly GameProgress[]
  ): Promise<this> {
    const userId = this.registered(user).id;
    await this.prisma.progress.createMany({
      data: games.map(({ gameId, sections }) => ({
        userId,
        gameId,
        sections: sections as unknown as Prisma.InputJsonValue,
      })),
    });
    return this;
  }

  /** A sync of the user before the one of the test. */
  async givenTheUserSynced(user: RegisterInput, progress: GameProgress): Promise<this> {
    await this.put(
      progress.gameId,
      ProgressHttpTestApi.bodyOf(progress),
      this.registered(user).token,
    );
    return this;
  }

  /** The account of the user is deleted straight in the database; the token of its registration stays valid. */
  async givenTheUserWasDeleted(user: RegisterInput): Promise<this> {
    await this.prisma.user.delete({ where: { id: this.registered(user).id } });
    return this;
  }

  // when…

  async whenTheProgressIsReadBy(user: RegisterInput): Promise<void> {
    this.answers = [await this.get(this.registered(user).token)];
  }

  async whenTheProgressIsReadWithoutAToken(): Promise<void> {
    this.answers = [await this.get()];
  }

  /** `GET /v1/me/progress` by `user`, with the id of `other` in the query. */
  async whenTheProgressIsReadByNamingInTheQuery(
    user: RegisterInput,
    other: RegisterInput,
  ): Promise<void> {
    this.answers = [
      await this.get(this.registered(user).token, `?userId=${this.registered(other).id}`),
    ];
  }

  async whenTheUserSyncs(user: RegisterInput, progress: GameProgress): Promise<void> {
    await this.whenTheUserSends(user, progress.gameId, ProgressHttpTestApi.bodyOf(progress));
  }

  /** `PUT /v1/me/progress/{gameId}` with any body, also one the contract rejects. */
  async whenTheUserSends(user: RegisterInput, gameId: string, body: object): Promise<void> {
    this.answers = [await this.put(gameId, body, this.registered(user).token)];
  }

  /** Every sync at the same time, each with the token of `user`. */
  async whenTheUserSyncsAtOnce(
    user: RegisterInput,
    ...progresses: readonly GameProgress[]
  ): Promise<void> {
    const token = this.registered(user).token;
    this.answers = await Promise.all(
      progresses.map((progress) =>
        this.put(progress.gameId, ProgressHttpTestApi.bodyOf(progress), token),
      ),
    );
  }

  /** A sync of `user` whose body also names `other` as its user. */
  async whenTheUserSyncsNamingInTheBody(
    user: RegisterInput,
    other: RegisterInput,
    progress: GameProgress,
  ): Promise<void> {
    const body = { ...ProgressHttpTestApi.bodyOf(progress), userId: this.registered(other).id };
    await this.whenTheUserSends(user, progress.gameId, body);
  }

  /** A sync of `user` with the id of `other` in the query. */
  async whenTheUserSyncsNamingInTheQuery(
    user: RegisterInput,
    other: RegisterInput,
    progress: GameProgress,
  ): Promise<void> {
    this.answers = [
      await this.put(
        progress.gameId,
        ProgressHttpTestApi.bodyOf(progress),
        this.registered(user).token,
        `?userId=${this.registered(other).id}`,
      ),
    ];
  }

  async whenTheProgressIsSyncedWithoutAToken(progress: GameProgress): Promise<void> {
    this.answers = [await this.put(progress.gameId, ProgressHttpTestApi.bodyOf(progress))];
  }

  // then…

  thenTheAnswerIs(status: number): void {
    expect(this.last().status).toBe(status);
  }

  /** The answers of the syncs sent at once, in order. */
  thenEveryAnswerIs(status: number): void {
    expect(this.answers.map((answer) => answer.status)).toEqual(this.answers.map(() => status));
  }

  /** The answer of a read: exactly these games, in order. */
  thenTheGamesReadAre(...games: readonly GameProgress[]): void {
    expect(this.last().body).toEqual({ games });
  }

  /** The answer of a sync: the consolidated value of what was sent. */
  thenTheAnswerIsTheProgress(progress: GameProgress): void {
    expect(this.last().body).toEqual(progress);
  }

  thenTheProblemCodeIs(code: string): void {
    expect((this.last().body as { code: string }).code).toBe(code);
  }

  thenItAsksForABearerToken(): void {
    expect(this.last().headers['www-authenticate']).toBe('Bearer');
  }

  /** The same header the guard sends for a token that is no longer valid (RFC 6750 §3). */
  thenItSaysTheTokenIsInvalid(): void {
    expect(this.last().headers['www-authenticate']).toBe('Bearer error="invalid_token"');
  }

  thenTheAnswerDoesNotShow(text: string): void {
    expect(this.last().text).not.toContain(text);
  }

  /** What `GET /v1/me/progress` answers to `user`: exactly these games, in order. */
  async thenTheStoredProgressOf(
    user: RegisterInput,
    ...games: readonly GameProgress[]
  ): Promise<void> {
    expect(await this.readBack(user)).toEqual(games);
  }

  /** The ids of the levels of one section of the first game `user` reads back, in alphabetical order. */
  async thenTheStoredLevelsOf(
    user: RegisterInput,
    topology: string,
    ids: readonly string[],
  ): Promise<void> {
    const [progress] = await this.readBack(user);
    const section = progress?.sections[topology] as LevelsSection | undefined;
    expect(Object.keys(section?.levels ?? {}).sort()).toEqual(ids);
  }

  /**
   * The best attempts of `user` the ranking reads (ARQ-04-API §2), by level id; only the columns that the first
   * expected row names are compared.
   */
  async thenTheBestAttemptsOf(
    user: RegisterInput,
    ...rows: readonly Record<string, unknown>[]
  ): Promise<void> {
    const columns = Object.fromEntries(Object.keys(rows[0] ?? {}).map((column) => [column, true]));
    const stored = await this.prisma.bestAttempt.findMany({
      where: { userId: this.registered(user).id },
      orderBy: { levelId: 'asc' },
      select: columns as Prisma.BestAttemptSelect,
    });
    expect(stored).toEqual(rows);
  }

  async thenTheNumberOfBestAttemptsOf(user: RegisterInput, count: number): Promise<void> {
    expect(
      await this.prisma.bestAttempt.count({ where: { userId: this.registered(user).id } }),
    ).toBe(count);
  }

  async thenNoProgressIsStored(): Promise<void> {
    expect(await this.prisma.progress.count()).toBe(0);
  }

  async thenNoBestAttemptIsStored(): Promise<void> {
    expect(await this.prisma.bestAttempt.count()).toBe(0);
  }

  // helpers

  private server() {
    return request(this.app.getHttpServer());
  }

  private async get(token?: string, query = ''): Promise<request.Response> {
    const call = this.server().get(`/v1/me/progress${query}`);
    const response = await (token === undefined
      ? call
      : call.set('Authorization', `Bearer ${token}`));
    return this.checked('get', '/v1/me/progress', response);
  }

  private async put(
    gameId: string,
    body: object,
    token?: string,
    query = '',
  ): Promise<request.Response> {
    const call = this.server().put(`/v1/me/progress/${gameId}${query}`);
    const response = await (token === undefined
      ? call.send(body)
      : call.set('Authorization', `Bearer ${token}`).send(body));
    return this.checked('put', '/v1/me/progress/{gameId}', response);
  }

  /** Checks the answer against the contract and returns it. */
  private checked(
    method: 'get' | 'put',
    path: string,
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

  private async readBack(user: RegisterInput): Promise<GameProgress[]> {
    const response = await this.get(this.registered(user).token);
    return (response.body as { games: GameProgress[] }).games;
  }

  private registered(user: RegisterInput): Registered {
    const registered = this.users.get(user.email);
    if (registered === undefined)
      throw new Error(`${user.email} was not registered with givenTheUsers`);
    return registered;
  }

  private last(): request.Response {
    const answer = this.answers.at(-1);
    expect(answer).toBeDefined();
    return answer as request.Response;
  }
}
