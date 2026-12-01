import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import type { PrismaClient } from '../../src/prisma/generated/client.js';
import { createContractChecker } from '../support/contract.js';
import { createTestApp } from '../support/test-app.js';
import { createTestPrisma, truncateAll } from '../support/test-database.js';

const EXAMPLES = resolve(import.meta.dirname, '../../docs/contracts/examples');

interface ProgressBody {
  gameId: string;
  sections: Record<string, unknown>;
}

function example<T>(file: string): T {
  return JSON.parse(readFileSync(resolve(EXAMPLES, file), 'utf8')) as T;
}

const deviceOf = () => example<ProgressBody>('E-COM-2.device.progress.json');
const serverOf = () => example<ProgressBody>('E-COM-2.server.progress.json');
const consolidatedOf = () => example<ProgressBody>('E-COM-2.consolidated.progress.json');

const ANA = {
  email: 'ana@example.com',
  password: 'a long passphrase of mine',
  displayName: 'AnaP',
};
const LUIS = {
  email: 'luis@example.com',
  password: 'another long passphrase',
  displayName: 'Luis',
};

/** The levels the tests sync results of. Only the catalog columns matter here (id, variant and topology). */
const CATALOG: readonly { id: string; gameId: string; topology: string }[] = [
  ...Array.from({ length: 8 }, (_, index) => ({
    id: `fit-hex-00${index + 1}`,
    gameId: 'hexa-fit',
    topology: 'hex',
  })),
  { id: 'fit-square-001', gameId: 'hexa-fit', topology: 'square' },
  { id: 'sort-hex-007', gameId: 'hexa-sort', topology: 'hex' },
  { id: 'sort-any-001', gameId: 'hexa-sort', topology: 'any' },
];

const FIT_ATTEMPT = { stars: 2, timeMs: 41000, moves: 6, achievedAt: '2026-11-20T10:00:00Z' };

/** One valid body per variant, for the flow of every `gameId` (ESTRATEGIA-PRUEBAS §3). */
const BODY_BY_GAME: Readonly<Record<string, { sections: Record<string, unknown> }>> = {
  'hexa-lines': {
    sections: {
      hex: { kind: 'highScore', best: { score: 1240, achievedAt: '2026-11-12T18:30:00Z' } },
    },
  },
  'hexa-merge': {
    sections: {
      tri: { kind: 'highScore', best: { score: 5120, achievedAt: '2026-11-14T08:00:00Z' } },
    },
  },
  'hexa-fit': {
    sections: { square: { kind: 'levels', levels: { 'fit-square-001': FIT_ATTEMPT } } },
  },
  'hexa-sort': {
    sections: {
      hex: {
        kind: 'levels',
        levels: { 'sort-hex-007': { moves: 14, score: 900, achievedAt: '2026-11-15T09:00:00Z' } },
      },
      // A Hexa Sort level of topology `any` is played with any topology (RN-COM-75)
      square: {
        kind: 'levels',
        levels: { 'sort-any-001': { moves: 9, score: 400, achievedAt: '2026-11-15T09:30:00Z' } },
      },
    },
  },
};

/** A body with one Hexa Fit level of `fit-hex-00n`. */
function fitBody(levelId: string, attempt: Record<string, unknown> = FIT_ATTEMPT) {
  return { sections: { hex: { kind: 'levels', levels: { [levelId]: attempt } } } };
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

describe('API-03 · PUT /v1/me/progress/{gameId} (PostgreSQL)', () => {
  let app: NestExpressApplication;
  let anaId: string;
  let anaToken: string;
  let luisToken: string;

  async function register(account: typeof ANA): Promise<{ id: string; token: string }> {
    const response = await request(app.getHttpServer()).post('/v1/auth/register').send(account);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: account.email } });
    return { id: user.id, token: (response.body as { accessToken: string }).accessToken };
  }

  /** `PUT /v1/me/progress/{gameId}`, checked against the contract. */
  async function sync(gameId: string, body: unknown, token?: string) {
    const call = request(app.getHttpServer()).put(`/v1/me/progress/${gameId}`);
    const response = await (token === undefined
      ? call.send(body as object)
      : call.set('Authorization', `Bearer ${token}`).send(body as object));
    expect(
      contract.check('put', '/v1/me/progress/{gameId}', {
        status: response.status,
        headers: response.headers,
        body: response.body,
      }),
    ).toEqual([]);
    return response;
  }

  /** `GET /v1/me/progress` of a user, the way the app reads it back. */
  async function storedProgress(token: string): Promise<ProgressBody[]> {
    const response = await request(app.getHttpServer())
      .get('/v1/me/progress')
      .set('Authorization', `Bearer ${token}`);
    return (response.body as { games: ProgressBody[] }).games;
  }

  beforeAll(async () => {
    app = await createTestApp({
      database: true,
      env: { THROTTLE_AUTH_LIMIT: '1000', THROTTLE_LIMIT: '1000' },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateAll(prisma);
    await prisma.level.createMany({
      data: CATALOG.map((level) => ({ ...level, order: 1, version: 1, data: { id: level.id } })),
    });
    const ana = await register(ANA);
    anaId = ana.id;
    anaToken = ana.token;
    luisToken = (await register(LUIS)).token;
  });

  describe('E-COM-2 · the device syncs with a server that already has other results', () => {
    it('should_store_the_consolidated_progress_when_the_device_sends_all_its_levels', async () => {
      // Arrange
      await sync('hexa-fit', { sections: serverOf().sections }, anaToken);

      // Act
      await sync('hexa-fit', { sections: deviceOf().sections }, anaToken);

      // Assert
      expect(await storedProgress(anaToken)).toEqual([consolidatedOf()]);
    });

    it('should_answer_the_consolidated_value_of_only_the_levels_that_were_sent', async () => {
      // Arrange
      await sync('hexa-fit', { sections: serverOf().sections }, anaToken);

      // Act
      const response = await sync('hexa-fit', { sections: deviceOf().sections }, anaToken);

      // Assert: fit-hex-004 is stored but was not sent, so it is not in the answer
      const levels = (consolidatedOf().sections['hex'] as { levels: Record<string, unknown> })
        .levels;
      delete levels['fit-hex-004'];
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        gameId: 'hexa-fit',
        sections: { hex: { kind: 'levels', levels } },
      });
    });

    it('should_store_the_same_progress_when_the_server_and_the_device_sync_in_the_other_order', async () => {
      // Arrange
      await sync('hexa-fit', { sections: deviceOf().sections }, anaToken);

      // Act
      await sync('hexa-fit', { sections: serverOf().sections }, anaToken);

      // Assert
      expect(await storedProgress(anaToken)).toEqual([consolidatedOf()]);
    });

    it('should_keep_the_stored_progress_when_the_same_request_is_repeated', async () => {
      // Arrange
      await sync('hexa-fit', { sections: serverOf().sections }, anaToken);
      await sync('hexa-fit', { sections: deviceOf().sections }, anaToken);

      // Act: the app did not get the answer and sends again (RN-COM-84)
      const response = await sync('hexa-fit', { sections: deviceOf().sections }, anaToken);

      // Assert
      expect(response.status).toBe(200);
      expect(await storedProgress(anaToken)).toEqual([consolidatedOf()]);
    });

    it('should_add_one_level_when_the_body_has_only_the_level_that_changed', async () => {
      // Arrange
      await sync('hexa-fit', { sections: serverOf().sections }, anaToken);

      // Act: the example of the contract, only fit-hex-003
      const response = await sync('hexa-fit', example('sync.progress-update.json'), anaToken);

      // Assert
      expect(response.status).toBe(200);
      expect(await storedProgress(anaToken)).toEqual([consolidatedOf()]);
    });
  });

  describe('API-03 · the flow of every variant', () => {
    it.each(Object.keys(BODY_BY_GAME))(
      'should_read_back_what_was_synced_when_the_variant_is_%s',
      async (gameId) => {
        // Arrange
        const body = BODY_BY_GAME[gameId] as { sections: Record<string, unknown> };

        // Act
        const response = await sync(gameId, body, anaToken);

        // Assert
        expect(response.status).toBe(200);
        expect(response.body).toEqual({ gameId, sections: body.sections });
        expect(await storedProgress(anaToken)).toEqual([{ gameId, sections: body.sections }]);
      },
    );

    it('should_store_one_best_attempt_per_level_when_a_variant_has_levels', async () => {
      // Act
      await sync('hexa-sort', BODY_BY_GAME['hexa-sort'], anaToken);

      // Assert: the rows the ranking reads (ARQ-04-API §2)
      const rows = await prisma.bestAttempt.findMany({
        where: { userId: anaId },
        orderBy: { levelId: 'asc' },
        select: { gameId: true, topology: true, levelId: true, moves: true, score: true },
      });
      expect(rows).toEqual([
        { gameId: 'hexa-sort', topology: 'square', levelId: 'sort-any-001', moves: 9, score: 400 },
        { gameId: 'hexa-sort', topology: 'hex', levelId: 'sort-hex-007', moves: 14, score: 900 },
      ]);
    });

    it('should_store_one_best_attempt_per_topology_when_the_variant_has_a_record', async () => {
      // Act
      await sync('hexa-lines', BODY_BY_GAME['hexa-lines'], anaToken);

      // Assert
      const rows = await prisma.bestAttempt.findMany({
        where: { userId: anaId },
        select: { gameId: true, topology: true, levelId: true, score: true },
      });
      expect(rows).toEqual([{ gameId: 'hexa-lines', topology: 'hex', levelId: '', score: 1240 }]);
    });
  });

  describe('RN-COM-108 · results that are not possible', () => {
    const cases: readonly [string, string, unknown][] = [
      [
        'a date more than 5 minutes in the future',
        'hexa-fit',
        fitBody('fit-hex-001', { ...FIT_ATTEMPT, achievedAt: '2999-01-01T00:00:00Z' }),
      ],
      ['a level that is not published', 'hexa-fit', fitBody('fit-hex-999')],
      ['a level of another topology', 'hexa-fit', fitBody('fit-square-001')],
      [
        'a score over the cap of the variant',
        'hexa-lines',
        {
          sections: {
            hex: {
              kind: 'highScore',
              best: { score: 999_999_999, achievedAt: '2026-11-20T10:00:00Z' },
            },
          },
        },
      ],
    ];

    it.each(cases)(
      'should_answer_400_implausible_result_and_store_nothing_when_the_body_has_%s',
      async (_name, gameId, body) => {
        // Act
        const response = await sync(gameId, body, anaToken);

        // Assert
        expect(response.status).toBe(400);
        expect((response.body as { code: string }).code).toBe('implausible-result');
        expect(await prisma.progress.count()).toBe(0);
        expect(await prisma.bestAttempt.count()).toBe(0);
      },
    );

    it('should_keep_the_previous_progress_when_one_result_of_the_body_is_not_possible', async () => {
      // Arrange
      await sync('hexa-fit', fitBody('fit-hex-001'), anaToken);
      const body = {
        sections: {
          hex: {
            kind: 'levels',
            levels: {
              'fit-hex-002': FIT_ATTEMPT,
              'fit-hex-999': FIT_ATTEMPT,
            },
          },
        },
      };

      // Act: one level that is not published rejects the whole update, also the good one
      const response = await sync('hexa-fit', body, anaToken);

      // Assert
      expect(response.status).toBe(400);
      expect((response.body as { code: string }).code).toBe('implausible-result');
      expect(await storedProgress(anaToken)).toEqual([
        { gameId: 'hexa-fit', ...fitBody('fit-hex-001') },
      ]);
    });
  });

  describe('SEC-API-06 · the path and the body are validated (also SEC-API-03 and 08)', () => {
    const cases: readonly [string, string, unknown][] = [
      ['an unknown variant in the path', 'hexa-tetris', BODY_BY_GAME['hexa-lines']],
      ['a body without sections', 'hexa-fit', {}],
      // The schema of the contract already bounds the stars and names the levels of each variant
      ['four stars', 'hexa-fit', fitBody('fit-hex-001', { ...FIT_ATTEMPT, stars: 4 })],
      ['zero stars', 'hexa-fit', fitBody('fit-hex-001', { ...FIT_ATTEMPT, stars: 0 })],
      [
        'a negative score',
        'hexa-lines',
        {
          sections: {
            hex: { kind: 'highScore', best: { score: -1, achievedAt: '2026-11-20T10:00:00Z' } },
          },
        },
      ],
      [
        'a level id of another variant',
        'hexa-sort',
        {
          sections: {
            hex: {
              kind: 'levels',
              levels: {
                'fit-hex-001': { moves: 3, score: 10, achievedAt: '2026-11-20T10:00:00Z' },
              },
            },
          },
        },
      ],
      ['a body with no section', 'hexa-fit', { sections: {} }],
      [
        'an unknown topology',
        'hexa-fit',
        { sections: { octo: fitBody('fit-hex-001').sections.hex } },
      ],
      ['a record for a variant with levels', 'hexa-fit', BODY_BY_GAME['hexa-lines']],
      ['levels for a variant with a record', 'hexa-lines', BODY_BY_GAME['hexa-fit']],
      ['a Hexa Sort attempt in Hexa Fit', 'hexa-fit', BODY_BY_GAME['hexa-sort']],
      ['a field that is not in the contract', 'hexa-fit', { ...fitBody('fit-hex-001'), extra: 1 }],
    ];

    it.each(cases)(
      'should_answer_400_validation_failed_when_the_request_has_%s',
      async (_name, gameId, body) => {
        // Act
        const response = await sync(gameId, body, anaToken);

        // Assert
        expect(response.status).toBe(400);
        expect((response.body as { code: string }).code).toBe('validation-failed');
        expect(await prisma.progress.count()).toBe(0);
      },
    );

    it('should_answer_400_without_repeating_the_values_that_were_sent_when_the_body_is_invalid', async () => {
      // Act
      const response = await sync(
        'hexa-fit',
        fitBody('fit-hex-001', { ...FIT_ATTEMPT, timeMs: 'secret-value-123' }),
        anaToken,
      );

      // Assert (D-51, SEC-API-08)
      expect(response.status).toBe(400);
      expect(response.text).not.toContain('secret-value-123');
    });
  });

  describe('SEC-API-01 · the progress is always the one of the user of the token', () => {
    it('should_answer_400_when_the_body_names_a_user', async () => {
      // Act: the body cannot choose whose progress it changes
      const response = await sync(
        'hexa-fit',
        { ...fitBody('fit-hex-001'), userId: anaId },
        luisToken,
      );

      // Assert
      expect(response.status).toBe(400);
      expect((response.body as { code: string }).code).toBe('validation-failed');
      expect(await storedProgress(anaToken)).toEqual([]);
    });

    it('should_store_the_progress_for_the_user_of_the_token_when_the_query_names_another_user', async () => {
      // Act: Luis puts the id of Ana in the query
      const response = await request(app.getHttpServer())
        .put(`/v1/me/progress/hexa-fit?userId=${anaId}`)
        .set('Authorization', `Bearer ${luisToken}`)
        .send(fitBody('fit-hex-001'));

      // Assert: the query is not read; the progress is of Luis, and Ana has none
      expect(response.status).toBe(200);
      expect(await storedProgress(anaToken)).toEqual([]);
      expect(await storedProgress(luisToken)).toEqual([
        { gameId: 'hexa-fit', ...fitBody('fit-hex-001') },
      ]);
    });

    it('should_answer_401_and_store_nothing_when_there_is_no_token', async () => {
      // Act
      const response = await sync('hexa-fit', fitBody('fit-hex-001'));

      // Assert
      expect(response.status).toBe(401);
      expect(response.headers['www-authenticate']).toBe('Bearer');
      expect(await prisma.progress.count()).toBe(0);
    });
  });

  describe('ARQ-04-API §3 · syncs of the same user at the same time', () => {
    it('should_keep_every_level_when_8_syncs_of_the_same_variant_arrive_at_once', async () => {
      // Arrange: 8 devices, each with a different level, and no stored progress yet
      const ids = CATALOG.filter((level) => level.id.startsWith('fit-hex-')).map(
        (level) => level.id,
      );

      // Act
      const responses = await Promise.all(ids.map((id) => sync('hexa-fit', fitBody(id), anaToken)));

      // Assert: no sync lost the levels of another (FOR UPDATE)
      expect(responses.map((response) => response.status)).toEqual(ids.map(() => 200));
      const [progress] = await storedProgress(anaToken);
      expect(Object.keys((progress?.sections['hex'] as { levels: object }).levels).sort()).toEqual(
        ids,
      );
      expect(await prisma.bestAttempt.count({ where: { userId: anaId } })).toBe(8);
    });
  });
});
