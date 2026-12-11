import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type request from 'supertest';
import type { PrismaClient } from '../../../src/prisma/generated/client.js';
import type { StoredResult } from '../in-memory-best-attempt-reader.js';
import { LevelMother } from '../mothers/level.mother.js';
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

const EXAMPLES = resolve(import.meta.dirname, '../../../docs/contracts/examples');

/** The levels the rankings of the tests name, published at start. */
const PUBLISHED_LEVELS = ['fit-hex-003', 'fit-hex-004', 'sort-any-002'];

const ROUTE: ContractRoute = ['get', '/v1/leaderboard/{gameId}'];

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
export class LeaderboardHttpTestApi extends HttpTestApi<PrismaClient> {
  private readonly tokens = new Map<string, string>();

  private constructor(
    app: NestExpressApplication,
    prisma: PrismaClient,
    contract: ContractChecker,
  ) {
    super(app, prisma, contract);
  }

  /** A new API on an empty database: the page cache lives in the app, so it never carries answers over. */
  static async start(): Promise<LeaderboardHttpTestApi> {
    const prisma = await emptyDatabase();
    await prisma.level.createMany({
      data: PUBLISHED_LEVELS.map((id) => {
        const { gameId, topology, level } = LevelMother.change(1n, id);
        return { id, gameId, topology, order: 1, version: 1, data: level as object };
      }),
    });
    const app = await createTestApp({ database: true, env: HIGH_LIMITS });
    return new LeaderboardHttpTestApi(app, prisma, await contractChecker());
  }

  /** Each player (by public name) registers once and syncs the result, like the app does. */
  givenTheSyncedResults(...results: readonly StoredResult[]): this {
    for (const result of results) {
      this.arrange(async () => {
        const token = await this.tokenOf(result.displayName);
        const call = this.server().put(`/v1/me/progress/${result.scope.gameId}`);
        const response = await this.withToken(call, token).send(progressWith(result));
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
    return this.arrange(async () => {
      const token = await this.tokenOf(withPowers.displayName);
      const call = this.server().put(`/v1/me/progress/${withPowers.scope.gameId}`);
      const response = await this.withToken(call, token).send(
        progressWithPowers(withPowers, ranked),
      );
      expect(response.status).toBe(200);
    });
  }

  /** The player already read the ranking, so its page is in the cache. */
  givenThePlayerReadTheRanking(name: string, gameId: string, query: string): this {
    return this.arrange(async () => {
      this.checked(await this.read(gameId, query, await this.tokenOf(name)), ROUTE);
    });
  }

  async whenThePlayerReadsTheRanking(name: string, gameId: string, query: string): Promise<void> {
    await this.arranged();
    this.answers = [await this.read(gameId, query, await this.tokenOf(name))];
  }

  async whenSomeoneReadsTheRanking(gameId: string, query: string): Promise<void> {
    await this.arranged();
    this.answers = [await this.read(gameId, query)];
  }

  async whenSomeoneReadsTheRankingWithAnInvalidToken(gameId: string, query: string): Promise<void> {
    await this.arranged();
    this.answers = [await this.read(gameId, query, 'not-a-valid-token')];
  }

  /** The body is the ranking of an example of the contract (`docs/contracts/examples`). */
  thenTheRankingIsTheOneOfTheExample(file: string): void {
    const example = JSON.parse(readFileSync(resolve(EXAMPLES, file), 'utf8')) as unknown;
    expect(this.last().body).toEqual(example);
  }

  thenTheRankingShows(expected: Record<string, unknown>): void {
    expect(this.last().body).toMatchObject(expected);
  }

  thenThereIsNoOwnPosition(): void {
    expect((this.last().body as { me: unknown }).me).toBeNull();
  }

  thenTheAnswerNeverShowsAnEmail(): void {
    expect(this.last().text).not.toContain('@example.com');
  }

  /** The answer of the `when…`, checked against the contract. */
  protected override last(): request.Response {
    return this.checked(super.last(), ROUTE);
  }

  private async read(gameId: string, query: string, token?: string): Promise<request.Response> {
    return this.withToken(this.server().get(`/v1/leaderboard/${gameId}?${query}`), token);
  }

  /** Registers the player the first time it is named, and answers its token. */
  private async tokenOf(name: string): Promise<string> {
    const known = this.tokens.get(name);
    if (known !== undefined) return known;
    const response = await this.server()
      .post('/v1/auth/register')
      .send(UserMother.account({ email: `${name.toLowerCase()}@example.com`, displayName: name }));
    expect(response.status).toBe(201);
    const token = (response.body as { accessToken: string }).accessToken;
    this.tokens.set(name, token);
    return token;
  }
}
