import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaClient } from '../../../src/prisma/generated/client.js';
import { createContractChecker } from '../contract.js';
import type { StoredResult } from '../in-memory-best-attempt-reader.js';
import { LevelMother } from '../mothers/level.mother.js';
import { UserMother } from '../mothers/user.mother.js';
import { createTestApp } from '../test-app.js';
import { createTestPrisma, truncateAll } from '../test-database.js';

const EXAMPLES = resolve(import.meta.dirname, '../../../docs/contracts/examples');

/** The levels the rankings of the tests name, published at start. */
const PUBLISHED_LEVELS = ['fit-hex-003', 'fit-hex-004', 'sort-any-002'];

const ROUTE = '/v1/leaderboard/{gameId}';

let contract: ReturnType<typeof createContractChecker> | undefined;

/** The checker of the contract, built once for every test of the file. */
function contractChecker(): ReturnType<typeof createContractChecker> {
  contract ??= createContractChecker();
  return contract;
}

/** The body of `PUT /v1/me/progress/{gameId}` that reports one result, like the app sends it. */
function progressWith(result: StoredResult): { sections: Record<string, unknown> } {
  const { scope, achievedAt } = result;
  if (scope.levelId === null) {
    return {
      sections: {
        [scope.topology]: { kind: 'highScore', best: { score: result.score, achievedAt } },
      },
    };
  }
  const attempt =
    scope.gameId === 'hexa-fit'
      ? { stars: result.stars, timeMs: result.timeMs, moves: result.moves, achievedAt }
      : { moves: result.moves, score: result.score, achievedAt };
  return {
    sections: { [scope.topology]: { kind: 'levels', levels: { [scope.levelId]: attempt } } },
  };
}

/**
 * The body of a sync that reports `withPowers`, a result of a game with powers, and `ranked`, the result without
 * powers of the same level or record, or none (RN-COM-116), like the app sends them apart.
 */
function progressWithPowers(
  withPowers: StoredResult,
  ranked: StoredResult | null,
): { sections: Record<string, unknown> } {
  const topology = withPowers.scope.topology;
  const section = progressWith(withPowers).sections[topology] as Record<string, unknown>;
  const rankedSection =
    ranked === null
      ? undefined
      : (progressWith(ranked).sections[topology] as Record<string, unknown>);
  const empty = withPowers.scope.levelId === null ? {} : { levels: {} };
  const rankedPart =
    rankedSection === undefined
      ? empty
      : withPowers.scope.levelId === null
        ? { best: rankedSection['best'] }
        : { levels: rankedSection['levels'] };
  return { sections: { [topology]: { ...section, ranked: rankedPart } } };
}

/**
 * The rankings as the real API answers them, over HTTP and PostgreSQL (API-04, D-231, ESTRATEGIA-PRUEBAS §5.1).
 *
 * `given…` queues what happened before (players who register and sync, a ranking already read) and returns this
 * API; a single `when…` runs the queue and then reads one ranking; `then…` checks the status, the body and that
 * the answer meets the contract. It hides `createTestApp`, `supertest`, the tokens and the database. The levels
 * `fit-hex-003`, `fit-hex-004` and `sort-any-002` are published at start.
 */
export class LeaderboardHttpTestApi {
  private readonly arrangement: (() => Promise<void>)[] = [];
  private readonly tokens = new Map<string, string>();
  private answer: request.Response | undefined;

  private constructor(
    private readonly app: NestExpressApplication,
    private readonly prisma: PrismaClient,
    private readonly contract: Awaited<ReturnType<typeof createContractChecker>>,
  ) {}

  /** A new API on an empty database: the page cache lives in the app, so it never carries answers over. */
  static async start(): Promise<LeaderboardHttpTestApi> {
    const prisma = createTestPrisma();
    await truncateAll(prisma);
    await prisma.level.createMany({
      data: PUBLISHED_LEVELS.map((id) => {
        const { gameId, topology, level } = LevelMother.change(1n, id);
        return { id, gameId, topology, order: 1, version: 1, data: level as object };
      }),
    });
    const app = await createTestApp({
      database: true,
      env: { THROTTLE_AUTH_LIMIT: '1000', THROTTLE_LIMIT: '1000' },
    });
    return new LeaderboardHttpTestApi(app, prisma, await contractChecker());
  }

  async close(): Promise<void> {
    await this.app.close();
    await this.prisma.$disconnect();
  }

  /** Each player (by public name) registers once and syncs the result, like the app does. */
  givenTheSyncedResults(...results: readonly StoredResult[]): this {
    for (const result of results) {
      this.arrangement.push(async () => {
        const token = await this.tokenOf(result.displayName);
        const response = await request(this.app.getHttpServer())
          .put(`/v1/me/progress/${result.scope.gameId}`)
          .set('Authorization', `Bearer ${token}`)
          .send(progressWith(result));
        expect(response.status).toBe(200);
      });
    }
    return this;
  }

  /**
   * The player of `withPowers` registers once and syncs a result reached with powers, and `ranked`, the result
   * without powers of the same level or record, or `null` when there is none (RN-COM-116).
   */
  givenTheSyncedResultWithPowers(
    withPowers: StoredResult,
    ranked: StoredResult | null = null,
  ): this {
    this.arrangement.push(async () => {
      const token = await this.tokenOf(withPowers.displayName);
      const response = await request(this.app.getHttpServer())
        .put(`/v1/me/progress/${withPowers.scope.gameId}`)
        .set('Authorization', `Bearer ${token}`)
        .send(progressWithPowers(withPowers, ranked));
      expect(response.status).toBe(200);
    });
    return this;
  }

  /** The player already read the ranking, so its page is in the cache. */
  givenThePlayerReadTheRanking(name: string, gameId: string, query: string): this {
    this.arrangement.push(async () => {
      this.check(await this.read(gameId, query, await this.tokenOf(name)));
    });
    return this;
  }

  async whenThePlayerReadsTheRanking(name: string, gameId: string, query: string): Promise<void> {
    await this.arranged();
    this.answer = await this.read(gameId, query, await this.tokenOf(name));
  }

  async whenSomeoneReadsTheRanking(gameId: string, query: string): Promise<void> {
    await this.arranged();
    this.answer = await this.read(gameId, query);
  }

  async whenSomeoneReadsTheRankingWithAnInvalidToken(gameId: string, query: string): Promise<void> {
    await this.arranged();
    this.answer = await this.read(gameId, query, 'not-a-valid-token');
  }

  thenTheAnswerIs(status: number): void {
    expect(this.response().status).toBe(status);
  }

  /** The body is the ranking of an example of the contract (`docs/contracts/examples`). */
  thenTheRankingIsTheOneOfTheExample(file: string): void {
    const example = JSON.parse(readFileSync(resolve(EXAMPLES, file), 'utf8')) as unknown;
    expect(this.response().body).toEqual(example);
  }

  thenTheRankingShows(expected: Record<string, unknown>): void {
    expect(this.response().body).toMatchObject(expected);
  }

  thenThereIsNoOwnPosition(): void {
    expect((this.response().body as { me: unknown }).me).toBeNull();
  }

  thenTheAnswerNeverShowsAnEmail(): void {
    expect(this.response().text).not.toContain('@example.com');
  }

  thenTheProblemIs(status: number, code: string): void {
    const response = this.response();
    expect(response.status).toBe(status);
    expect((response.body as { code: string }).code).toBe(code);
  }

  /** The answer of the `when…`, already checked against the contract. */
  private response(): request.Response {
    if (this.answer === undefined) throw new Error('no ranking was read');
    this.check(this.answer);
    return this.answer;
  }

  private check(response: request.Response): void {
    expect(
      this.contract.check('get', ROUTE, {
        status: response.status,
        headers: response.headers,
        body: response.body,
      }),
    ).toEqual([]);
  }

  private async read(gameId: string, query: string, token?: string): Promise<request.Response> {
    const call = request(this.app.getHttpServer()).get(`/v1/leaderboard/${gameId}?${query}`);
    return token === undefined ? call : call.set('Authorization', `Bearer ${token}`);
  }

  /** Registers the player the first time it is named, and answers its token. */
  private async tokenOf(name: string): Promise<string> {
    const known = this.tokens.get(name);
    if (known !== undefined) return known;
    const response = await request(this.app.getHttpServer())
      .post('/v1/auth/register')
      .send(UserMother.account({ email: `${name.toLowerCase()}@example.com`, displayName: name }));
    expect(response.status).toBe(201);
    const token = (response.body as { accessToken: string }).accessToken;
    this.tokens.set(name, token);
    return token;
  }

  private async arranged(): Promise<void> {
    for (const step of this.arrangement.splice(0)) await step();
  }
}
