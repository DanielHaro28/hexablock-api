import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import type { PrismaClient } from '../../src/prisma/generated/client.js';
import { createContractChecker } from '../support/contract.js';
import { createTestApp } from '../support/test-app.js';
import { createTestPrisma, truncateAll } from '../support/test-database.js';

const EXAMPLES = resolve(import.meta.dirname, '../../docs/contracts/examples');

function example(file: string): Record<string, unknown> {
  return JSON.parse(readFileSync(resolve(EXAMPLES, file), 'utf8')) as Record<string, unknown>;
}

const LEVELS = [
  { id: 'fit-hex-003', gameId: 'hexa-fit', topology: 'hex' },
  { id: 'fit-hex-004', gameId: 'hexa-fit', topology: 'hex' },
  { id: 'sort-any-002', gameId: 'hexa-sort', topology: 'any' },
];

const AT = '2026-11-20T10:00:00Z';

function fitLevel(levelId: string, stars: number, timeMs: number, moves: number) {
  return {
    sections: {
      hex: { kind: 'levels', levels: { [levelId]: { stars, timeMs, moves, achievedAt: AT } } },
    },
  };
}

function sortLevel(moves: number, score: number) {
  return {
    sections: {
      hex: { kind: 'levels', levels: { 'sort-any-002': { moves, score, achievedAt: AT } } },
    },
  };
}

function record(topology: string, score: number) {
  return { sections: { [topology]: { kind: 'highScore', best: { score, achievedAt: AT } } } };
}

let contract: Awaited<ReturnType<typeof createContractChecker>>;
let prisma: PrismaClient;

beforeAll(async () => {
  contract = await createContractChecker();
  prisma = createTestPrisma();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('API-04 · GET /v1/leaderboard/{gameId} (PostgreSQL)', () => {
  let app: NestExpressApplication;
  const tokens: Record<string, string> = {};

  /** Registers a player with that public name and keeps the token. */
  async function register(displayName: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({
        email: `${displayName.toLowerCase()}@example.com`,
        password: 'a long passphrase of mine',
        displayName,
      });
    const token = (response.body as { accessToken: string }).accessToken;
    tokens[displayName] = token;
    return token;
  }

  async function sync(displayName: string, gameId: string, body: unknown): Promise<void> {
    const response = await request(app.getHttpServer())
      .put(`/v1/me/progress/${gameId}`)
      .set('Authorization', `Bearer ${tokens[displayName] as string}`)
      .send(body as object);
    expect(response.status).toBe(200);
  }

  /** `GET /v1/leaderboard/{gameId}?<query>`, checked against the contract. */
  async function leaderboard(gameId: string, query: string, token?: string) {
    const call = request(app.getHttpServer()).get(`/v1/leaderboard/${gameId}?${query}`);
    const response = await (token === undefined
      ? call
      : call.set('Authorization', `Bearer ${token}`));
    expect(
      contract.check('get', '/v1/leaderboard/{gameId}', {
        status: response.status,
        headers: response.headers,
        body: response.body,
      }),
    ).toEqual([]);
    return response;
  }

  beforeEach(async () => {
    // A new app per test: the page cache lives in the app and must not carry answers between tests
    app = await createTestApp({
      database: true,
      env: { THROTTLE_AUTH_LIMIT: '1000', THROTTLE_LIMIT: '1000' },
    });
    await truncateAll(prisma);
    await prisma.level.createMany({
      data: LEVELS.map((level) => ({ ...level, order: 1, version: 1, data: { id: level.id } })),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  describe('E-COM-3 · the ranking of a level through the API', () => {
    it('should_answer_the_example_with_the_own_position_when_ana_asks_for_the_hexa_fit_level', async () => {
      // Arrange
      for (const name of ['Ana', 'Beto', 'Caro']) await register(name);
      await sync('Ana', 'hexa-fit', fitLevel('fit-hex-003', 3, 50000, 4));
      await sync('Beto', 'hexa-fit', fitLevel('fit-hex-003', 3, 50000, 3));
      await sync('Caro', 'hexa-fit', fitLevel('fit-hex-003', 2, 30000, 6));

      // Act
      const response = await leaderboard(
        'hexa-fit',
        'topology=hex&levelId=fit-hex-003&limit=20',
        tokens['Ana'],
      );

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual(example('E-COM-3.fit-level.leaderboard.json'));
    });

    it('should_answer_the_example_without_own_position_when_the_hexa_sort_level_is_asked_without_a_token', async () => {
      // Arrange: a Hexa Sort level of topology `any`, played with hexagons
      for (const name of ['Ana', 'Beto', 'Caro']) await register(name);
      await sync('Ana', 'hexa-sort', sortLevel(12, 240));
      await sync('Beto', 'hexa-sort', sortLevel(12, 265));
      await sync('Caro', 'hexa-sort', sortLevel(10, 224));

      // Act
      const response = await leaderboard('hexa-sort', 'topology=hex&levelId=sort-any-002&limit=20');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual(example('E-COM-3.sort-level.leaderboard.json'));
    });
  });

  describe('API-04 · the flow of every variant', () => {
    it.each([
      ['hexa-lines', record('hex', 1240), 'topology=hex', { score: 1240 }],
      ['hexa-merge', record('hex', 5120), 'topology=hex', { score: 5120 }],
      [
        'hexa-fit',
        fitLevel('fit-hex-003', 2, 41000, 6),
        'topology=hex&levelId=fit-hex-003',
        { stars: 2, timeMs: 41000, moves: 6 },
      ],
      [
        'hexa-sort',
        sortLevel(9, 400),
        'topology=hex&levelId=sort-any-002',
        { moves: 9, score: 400 },
      ],
    ])(
      'should_show_the_synced_result_in_the_ranking_when_the_variant_is_%s',
      async (gameId, body, query, shown) => {
        // Arrange: register, sync and read back, like the app
        await register('Ana');
        await sync('Ana', gameId, body);

        // Act
        const response = await leaderboard(gameId, query, tokens['Ana']);

        // Assert: the position of the page and the own position are the same
        const entry = { rank: 1, displayName: 'Ana', ...shown };
        expect(response.body).toMatchObject({ gameId, total: 1, entries: [entry], me: entry });
      },
    );

    it('should_rank_by_completed_levels_and_stars_when_hexa_fit_is_asked_without_a_level', async () => {
      // Arrange: Ana completed two levels, Beto one with three stars
      await register('Ana');
      await register('Beto');
      await sync('Ana', 'hexa-fit', fitLevel('fit-hex-003', 1, 9000, 9));
      await sync('Ana', 'hexa-fit', fitLevel('fit-hex-004', 1, 9000, 9));
      await sync('Beto', 'hexa-fit', fitLevel('fit-hex-003', 3, 1000, 3));

      // Act
      const response = await leaderboard('hexa-fit', 'topology=hex');

      // Assert
      expect(response.body).toMatchObject({
        kind: 'levelsGlobal',
        levelId: null,
        entries: [
          { rank: 1, displayName: 'Ana', completedLevels: 2, totalStars: 2 },
          { rank: 2, displayName: 'Beto', completedLevels: 1, totalStars: 3 },
        ],
      });
    });

    it('should_answer_only_the_topology_that_was_asked_when_a_player_has_records_in_two', async () => {
      // Arrange
      await register('Ana');
      await register('Beto');
      await sync('Ana', 'hexa-lines', record('hex', 900));
      await sync('Beto', 'hexa-lines', record('square', 1500));

      // Act
      const response = await leaderboard('hexa-lines', 'topology=hex');

      // Assert
      expect(response.body).toMatchObject({
        total: 1,
        entries: [{ displayName: 'Ana', score: 900 }],
      });
    });
  });

  describe('RN-COM-106 · the own position and the public name', () => {
    it('should_answer_the_own_position_when_the_caller_is_outside_the_page', async () => {
      // Arrange: three records; Caro is third and the page has one entry
      for (const [name, score] of [
        ['Ana', 300],
        ['Beto', 200],
        ['Caro', 100],
      ] as const) {
        await register(name);
        await sync(name, 'hexa-lines', record('hex', score));
      }

      // Act
      const response = await leaderboard('hexa-lines', 'topology=hex&limit=1', tokens['Caro']);

      // Assert
      expect(response.body).toMatchObject({
        total: 3,
        limit: 1,
        offset: 0,
        entries: [{ rank: 1, displayName: 'Ana' }],
        me: { rank: 3, displayName: 'Caro', score: 100 },
      });
    });

    it('should_answer_without_own_position_and_not_401_when_the_token_is_not_valid', async () => {
      // Arrange: the route is public, so a bad token is only an anonymous caller
      await register('Ana');
      await sync('Ana', 'hexa-lines', record('hex', 300));

      // Act
      const response = await leaderboard('hexa-lines', 'topology=hex', 'not-a-valid-token');

      // Assert
      expect(response.status).toBe(200);
      expect((response.body as { me: unknown }).me).toBeNull();
    });

    it('should_never_answer_an_email_when_a_ranking_is_read', async () => {
      // Arrange
      await register('Ana');
      await sync('Ana', 'hexa-lines', record('hex', 300));

      // Act
      const response = await leaderboard('hexa-lines', 'topology=hex', tokens['Ana']);

      // Assert
      expect(response.text).not.toContain('@example.com');
    });
  });

  describe('D-42 · the page is cached and the own position is not', () => {
    it('should_answer_the_same_page_and_a_fresh_own_position_when_a_result_changes_within_30_seconds', async () => {
      // Arrange: Ana reads the ranking, then Beto syncs a better record
      await register('Ana');
      await register('Beto');
      await sync('Ana', 'hexa-lines', record('hex', 300));
      await leaderboard('hexa-lines', 'topology=hex', tokens['Ana']);
      await sync('Beto', 'hexa-lines', record('hex', 900));

      // Act
      const response = await leaderboard('hexa-lines', 'topology=hex', tokens['Ana']);

      // Assert: the page is still the cached one, but Ana's own position already counts Beto
      expect(response.body).toMatchObject({
        total: 1,
        entries: [{ rank: 1, displayName: 'Ana' }],
        me: { rank: 2, displayName: 'Ana' },
      });
    });
  });

  describe('SEC-API-03 · the request is validated', () => {
    it.each([
      ['an unknown variant', 'hexa-tetris', 'topology=hex'],
      ['no topology', 'hexa-lines', ''],
      ['an unknown topology', 'hexa-lines', 'topology=octo'],
      ['a level id with another shape', 'hexa-fit', 'topology=hex&levelId=level-1'],
      ['a page of more than 100', 'hexa-lines', 'topology=hex&limit=101'],
      ['a page of 0', 'hexa-lines', 'topology=hex&limit=0'],
      ['a negative offset', 'hexa-lines', 'topology=hex&offset=-1'],
      ['a level for a variant without levels', 'hexa-lines', 'topology=hex&levelId=fit-hex-003'],
      ['a user id in the query (SEC-API-01)', 'hexa-lines', 'topology=hex&userId=someone'],
    ])(
      'should_answer_400_validation_failed_when_the_request_has_%s',
      async (_name, gameId, query) => {
        // Act
        const response = await leaderboard(gameId, query);

        // Assert
        expect(response.status).toBe(400);
        expect((response.body as { code: string }).code).toBe('validation-failed');
      },
    );

    it.each([
      ['a level that is not published', 'hexa-fit', 'topology=hex&levelId=fit-hex-999'],
      ['a level of another topology', 'hexa-fit', 'topology=square&levelId=fit-hex-003'],
      ['a level of another variant', 'hexa-sort', 'topology=hex&levelId=fit-hex-003'],
    ])('should_answer_404_when_the_request_names_%s', async (_name, gameId, query) => {
      // Act
      const response = await leaderboard(gameId, query);

      // Assert
      expect(response.status).toBe(404);
      expect((response.body as { code: string }).code).toBe('not-found');
    });

    it('should_use_a_page_of_20_from_the_start_when_limit_and_offset_are_not_sent', async () => {
      // Act
      const response = await leaderboard('hexa-lines', 'topology=hex');

      // Assert (the defaults of the contract)
      expect(response.body).toMatchObject({
        limit: 20,
        offset: 0,
        total: 0,
        entries: [],
        me: null,
      });
    });
  });
});
