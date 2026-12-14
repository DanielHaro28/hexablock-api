import { expect } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type request from 'supertest';
import type { RegisterInput } from '../../../src/modules/auth/application/register-user.use-case.js';
import { Argon2PasswordHasher } from '../../../src/modules/auth/infrastructure/argon2-password-hasher.js';
import type { IBundledLevelSource } from '../../../src/modules/levels/application/bundled-level-source.js';
import { PublishBundledLevelsUseCase } from '../../../src/modules/levels/application/publish-bundled-levels.use-case.js';
import { PrismaLevelRepository } from '../../../src/modules/levels/infrastructure/prisma-level-repository.js';
import type { GameProgress } from '../../../src/modules/progress/domain/progress.js';
import type { RewardLevel } from '../../../src/modules/wallet/domain/reward-policy.js';
import type { SpendEntry } from '../../../src/modules/wallet/domain/wallet.js';
import type { Prisma, PrismaClient } from '../../../src/prisma/generated/client.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import type { LevelJson } from '../mothers/level.mother.js';
import type { SpendResultJson, WalletJson } from '../mothers/wallet.mother.js';
import { createTestApp } from '../test-app.js';
import { truncateAll } from '../test-database.js';
import {
  contractChecker,
  emptyDatabase,
  HIGH_LIMITS,
  HttpTestApi,
  type ContractChecker,
} from './http.test-api.js';
import { levelValidator } from './level-validation.test-api.js';

/** A user the test registered: its id in the database and the token of its registration. */
interface Registered {
  readonly id: string;
  readonly token: string;
}

const WALLET = '/v1/me/wallet';
const SPENDS = '/v1/me/wallet/spends';
const ADMIN = { email: 'admin@example.com', password: 'an administrator passphrase' };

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
export class WalletHttpTestApi extends HttpTestApi<PrismaClient> {
  private readonly users = new Map<string, Registered>();
  private adminToken: string | undefined;

  private constructor(
    app: NestExpressApplication,
    contract: ContractChecker,
    prisma: PrismaClient,
  ) {
    super(app, prisma, contract);
  }

  /** The API with PostgreSQL and limits high enough for any number of requests. Close it with {@link close}. */
  static async start(): Promise<WalletHttpTestApi> {
    const prisma = await emptyDatabase();
    const contract = await contractChecker();
    const app = await createTestApp({ database: true, env: HIGH_LIMITS });
    return new WalletHttpTestApi(app, contract, prisma);
  }

  /** Empties the database and forgets the users and the answers of the previous test. */
  async reset(): Promise<void> {
    await truncateAll(this.prisma);
    this.users.clear();
    this.adminToken = undefined;
    this.answers = [];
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

  /** Creates an administrator account (like the seed does) and keeps its token for catalog updates. */
  async givenAnAdministrator(): Promise<this> {
    await this.prisma.user.create({
      data: {
        email: ADMIN.email,
        displayName: 'Admin',
        role: 'ADMIN',
        passwordHash: await new Argon2PasswordHasher().hash(ADMIN.password),
      },
    });
    const response = await this.server().post('/v1/auth/login').send(ADMIN).expect(200);
    this.adminToken = (response.body as { accessToken: string }).accessToken;
    return this;
  }

  /** Publishes the levels whose place and `variant` section the honey reads (D-274); the topology is in the id. */
  async givenThePublishedLevels(...levels: readonly (RewardLevel | LevelJson)[]): Promise<this> {
    await this.prisma.level.createMany({
      data: levels.map((level) => {
        if ('topology' in level && 'version' in level) {
          return {
            id: level['id'] as string,
            gameId: level['gameId'] as string,
            topology: level['topology'] as string,
            order: level['order'] as number,
            version: level['version'] as number,
            data: level as Prisma.InputJsonValue,
          };
        }
        const { id, gameId, order, variant } = level;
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

  /** Syncs progress of the user through `PUT /v1/me/progress/{gameId}`. */
  async givenTheUserSyncedProgress(
    user: RegisterInput,
    ...games: readonly GameProgress[]
  ): Promise<this> {
    const token = this.registered(user).token;
    for (const { gameId, sections } of games) {
      const response = await this.checked(
        await this.withToken(this.server().put(`/v1/me/progress/${gameId}`), token).send({
          sections,
        }),
        ['put', '/v1/me/progress/{gameId}'],
      );
      expect(response.status).toBe(200);
    }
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

  /** The account of the user is deleted straight in the database; the token of its registration stays valid. */
  async givenTheUserWasDeleted(user: RegisterInput): Promise<this> {
    await this.prisma.user.delete({ where: { id: this.registered(user).id } });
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

  /** Updates a published level through `PUT /v1/levels/{id}` with the administrator token. */
  async whenAdminUpdatesLevel(level: LevelJson): Promise<void> {
    if (this.adminToken === undefined) {
      throw new Error('no administrator was created with givenAnAdministrator');
    }
    const id = level['id'] as string;
    const response = await this.checked(
      await this.withToken(this.server().put(`/v1/levels/${id}`), this.adminToken).send(level),
      ['put', '/v1/levels/{id}'],
    );
    expect(response.status).toBe(200);
  }

  /** Publishes bundled level updates via `PublishBundledLevelsUseCase` over an in-memory source. */
  async whenBundledLevelsUpdate(levels: readonly LevelJson[]): Promise<void> {
    const source: IBundledLevelSource = {
      load: async () =>
        levels.map((content) => ({
          path: `${content['id'] as string}.level.json`,
          content,
        })),
    };
    const publish = new PublishBundledLevelsUseCase(
      source,
      await levelValidator(),
      new PrismaLevelRepository(this.prisma as unknown as PrismaService),
    );
    await publish.execute();
  }

  // then…

  /** The Problem Details of the answer names this error. */
  thenTheProblemHasTheError(error: { pointer: string; code: string }): void {
    expect((this.last().body as { errors?: unknown[] }).errors).toContainEqual(error);
  }

  thenItAsksForABearerToken(): void {
    expect(this.last().headers['www-authenticate']).toBe('Bearer');
  }

  /** The same header the guard sends for a token that is no longer valid (RFC 6750 §3). */
  thenItSaysTheTokenIsInvalid(): void {
    expect(this.last().headers['www-authenticate']).toBe('Bearer error="invalid_token"');
  }

  /** The wallet answered: by `GET`, or inside the answer to a batch. */
  thenTheWalletIs(expected: WalletJson): void {
    const body = this.last().body as WalletJson | SpendResultJson;
    expect(withInstants('wallet' in body ? body.wallet : body)).toEqual(withInstants(expected));
  }

  /** Partial fields of the wallet answered by `GET` or inside a batch; `inventory` is matched exactly when given. */
  thenTheWalletHas(
    expected: Partial<Pick<WalletJson, 'earned' | 'spent' | 'balance' | 'inventory'>>,
  ): void {
    const body = this.last().body as WalletJson | SpendResultJson;
    const wallet = 'wallet' in body ? body.wallet : body;
    expect(wallet).toMatchObject(expected);
    if (expected.inventory !== undefined) {
      expect(wallet.inventory).toEqual(expected.inventory);
    }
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

  private async get(token?: string): Promise<request.Response> {
    return this.checked(await this.withToken(this.server().get(WALLET), token), ['get', WALLET]);
  }

  private async post(body: object, token?: string): Promise<request.Response> {
    return this.checked(await this.withToken(this.server().post(SPENDS), token).send(body), [
      'post',
      SPENDS,
    ]);
  }

  private registered(user: RegisterInput): Registered {
    const registered = this.users.get(user.email);
    if (registered === undefined)
      throw new Error(`${user.email} was not registered with givenTheUsers`);
    return registered;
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
