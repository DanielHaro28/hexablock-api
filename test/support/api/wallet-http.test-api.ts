import { expect } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { RegisterInput } from '../../../src/modules/auth/application/register-user.use-case.js';
import type { GameProgress } from '../../../src/modules/progress/domain/progress.js';
import type { RewardLevel } from '../../../src/modules/wallet/domain/reward-policy.js';
import type { SpendEntry } from '../../../src/modules/wallet/domain/wallet.js';
import type { Prisma, PrismaClient } from '../../../src/prisma/generated/client.js';
import { createContractChecker } from '../contract.js';
import type { SpendResultJson, WalletJson } from '../mothers/wallet.mother.js';
import { createTestApp } from '../test-app.js';
import { createTestPrisma, truncateAll } from '../test-database.js';

type ContractChecker = Awaited<ReturnType<typeof createContractChecker>>;

/** A user the test registered: its id in the database and the token of its registration. */
interface Registered {
  readonly id: string;
  readonly token: string;
}

const WALLET = '/v1/me/wallet';
const SPENDS = '/v1/me/wallet/spends';

/**
 * The honey wallet of the users through the real API, over HTTP and PostgreSQL (ECO-03, RN-ECO-21, 30 to 34,
 * SEC-API-01, D-231). It hides `createTestApp`, `supertest`, the tokens and the database. `given…` registers users,
 * publishes the levels the honey reads, stores progress or sends earlier batches; a single `when…` reads the wallet
 * or sends batches; `then…` reads the answers and the stored rows. A user is named by its account (`UserMother`).
 * Every answer of both routes is checked against the contract.
 *
 * The API answers every `createdAt` with milliseconds (the precision of the column, ARQ-04-API §7), so the dates of
 * an expected wallet are compared as instants: `…T15:00:00Z` is the same as `…T15:00:00.000Z`.
 */
export class WalletHttpTestApi {
  private readonly users = new Map<string, Registered>();
  private answers: request.Response[] = [];

  private constructor(
    private readonly app: NestExpressApplication,
    private readonly contract: ContractChecker,
    private readonly prisma: PrismaClient,
  ) {}

  /** The API with PostgreSQL and limits high enough for any number of requests. Close it with {@link close}. */
  static async start(): Promise<WalletHttpTestApi> {
    const prisma = createTestPrisma();
    await truncateAll(prisma);
    const contract = await createContractChecker();
    const app = await createTestApp({
      database: true,
      env: { THROTTLE_AUTH_LIMIT: '1000', THROTTLE_LIMIT: '1000' },
    });
    return new WalletHttpTestApi(app, contract, prisma);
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

  /** Publishes the levels whose place and `variant` section the honey reads (D-274); the topology is in the id. */
  async givenThePublishedLevels(...levels: readonly RewardLevel[]): Promise<this> {
    await this.prisma.level.createMany({
      data: levels.map(({ id, gameId, order, variant }) => {
        const topology = id.split('-')[1] ?? '';
        return {
          id,
          gameId,
          topology,
          order,
          version: 1,
          data: { id, gameId, topology, order, version: 1, variant } as Prisma.InputJsonValue,
        };
      }),
    });
    return this;
  }

  /** Stores progress of the user straight in the database, as consolidated syncs leave it. */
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

  /** A batch of the user before the one of the test; every entry must be accepted. */
  async givenTheUserSpent(user: RegisterInput, ...entries: readonly SpendEntry[]): Promise<this> {
    const response = await this.post({ entries }, this.registered(user).token);
    expect(response.status).toBe(200);
    expect((response.body as SpendResultJson).results.map((result) => result.status)).toEqual(
      entries.map(() => 'accepted'),
    );
    return this;
  }

  // when…

  async whenTheWalletIsReadBy(user: RegisterInput): Promise<void> {
    this.answers = [await this.get(this.registered(user).token)];
  }

  async whenTheWalletIsReadWithoutAToken(): Promise<void> {
    this.answers = [await this.get()];
  }

  async whenTheUserSends(user: RegisterInput, ...entries: readonly SpendEntry[]): Promise<void> {
    await this.whenTheUserSendsTheBody(user, { entries });
  }

  /** `POST /v1/me/wallet/spends` with any body, also one the contract rejects. */
  async whenTheUserSendsTheBody(user: RegisterInput, body: object): Promise<void> {
    this.answers = [await this.post(body, this.registered(user).token)];
  }

  /** The same batch twice, one after the other. */
  async whenTheUserSendsTwice(
    user: RegisterInput,
    ...entries: readonly SpendEntry[]
  ): Promise<void> {
    const token = this.registered(user).token;
    this.answers = [await this.post({ entries }, token), await this.post({ entries }, token)];
  }

  /** One batch per entry, all at the same time, each with the token of `user`. */
  async whenTheUserSendsAtOnce(
    user: RegisterInput,
    ...entries: readonly SpendEntry[]
  ): Promise<void> {
    const token = this.registered(user).token;
    this.answers = await Promise.all(
      entries.map((entry) => this.post({ entries: [entry] }, token)),
    );
  }

  async whenSpendsAreSentWithoutAToken(...entries: readonly SpendEntry[]): Promise<void> {
    this.answers = [await this.post({ entries })];
  }

  // then…

  thenTheAnswerIs(status: number): void {
    expect(this.last().status).toBe(status);
  }

  thenTheProblemCodeIs(code: string): void {
    expect((this.last().body as { code: string }).code).toBe(code);
  }

  /** The Problem Details of the answer names this error. */
  thenTheProblemHasTheError(error: { pointer: string; code: string }): void {
    expect((this.last().body as { errors?: unknown[] }).errors).toContainEqual(error);
  }

  thenItAsksForABearerToken(): void {
    expect(this.last().headers['www-authenticate']).toBe('Bearer');
  }

  /** The wallet answered: by `GET`, or inside the answer to a batch. */
  thenTheWalletIs(expected: WalletJson): void {
    const body = this.last().body as WalletJson | SpendResultJson;
    expect(withInstants('wallet' in body ? body.wallet : body)).toEqual(withInstants(expected));
  }

  /** The whole answer to the batch. */
  thenTheResultIs(expected: SpendResultJson): void {
    const body = this.last().body as SpendResultJson;
    expect({ ...body, wallet: withInstants(body.wallet) }).toEqual({
      ...expected,
      wallet: withInstants(expected.wallet),
    });
  }

  /** Both batches got exactly the same answer. */
  thenBothAnswersAreTheSame(): void {
    expect(this.answers).toHaveLength(2);
    expect(this.answers[1]?.status).toBe(200);
    expect(this.answers[1]?.body).toEqual(this.answers[0]?.body);
  }

  /** The statuses of the outcomes of every batch sent at once, sorted. */
  thenTheOutcomesOfTheBatchesAre(...statuses: readonly string[]): void {
    const outcomes = this.answers.flatMap((answer) => {
      expect(answer.status).toBe(200);
      return (answer.body as SpendResultJson).results.map((result) =>
        result.status === 'accepted' ? 'accepted' : `rejected:${result.reason}`,
      );
    });
    expect(outcomes.sort()).toEqual([...statuses].sort());
  }

  /** The ids of the entries kept for `user`, in any order. */
  async thenTheKeptSpendsOf(user: RegisterInput, ...ids: readonly string[]): Promise<void> {
    const rows = await this.prisma.spendEntry.findMany({
      where: { userId: this.registered(user).id },
      select: { id: true },
    });
    expect(rows.map((row) => row.id).sort()).toEqual([...ids].sort());
  }

  async thenNoSpendIsStored(): Promise<void> {
    expect(await this.prisma.spendEntry.count()).toBe(0);
  }

  // helpers

  private server() {
    return request(this.app.getHttpServer());
  }

  private async get(token?: string): Promise<request.Response> {
    const call = this.server().get(WALLET);
    const response = await (token === undefined
      ? call
      : call.set('Authorization', `Bearer ${token}`));
    return this.checked('get', WALLET, response);
  }

  private async post(body: object, token?: string): Promise<request.Response> {
    const call = this.server().post(SPENDS);
    const response = await (token === undefined
      ? call.send(body)
      : call.set('Authorization', `Bearer ${token}`).send(body));
    return this.checked('post', SPENDS, response);
  }

  /** Checks the answer against the contract and returns it. */
  private checked(
    method: 'get' | 'post',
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

/** `wallet` with every `createdAt` of its history as an instant in ISO 8601 with milliseconds. */
function withInstants(wallet: WalletJson): WalletJson {
  return {
    ...wallet,
    history: wallet.history.map((entry) => ({
      ...entry,
      createdAt: new Date(entry.createdAt).toISOString(),
    })),
  };
}
