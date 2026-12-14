import { expect } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Argon2PasswordHasher } from '../../../src/modules/auth/infrastructure/argon2-password-hasher.js';
import type { PrismaClient } from '../../../src/prisma/generated/client.js';
import { createTestApp } from '../test-app.js';
import { truncateAll } from '../test-database.js';
import {
  contractChecker,
  emptyDatabase,
  HIGH_LIMITS,
  HttpTestApi,
  type ContractChecker,
  type ContractRoute,
} from './http.test-api.js';

const ADMIN_USER = {
  email: 'admin-panel@example.com',
  password: 'an admin panel passphrase',
  displayName: 'AdminPanel',
};

const PLAYER_USER = {
  email: 'player-panel@example.com',
  password: 'a player panel passphrase',
  displayName: 'PlayerPanel',
};

const SECOND_PLAYER_USER = {
  email: 'player-two@example.com',
  password: 'a second player passphrase',
  displayName: 'PlayerTwo',
};

/**
 * E2E Testing API for the read-only Admin Panel (`GET /admin*` and `GET /v1/admin/*`, issue #125, D-231).
 */
export class AdminHttpTestApi extends HttpTestApi<PrismaClient> {
  private readonly tokens = new Map<'admin' | 'player' | 'player2', string>();
  private route: ContractRoute | undefined;

  private constructor(
    app: NestExpressApplication,
    prisma: PrismaClient,
    contract: ContractChecker,
  ) {
    super(app, prisma, contract);
  }

  static async start(): Promise<AdminHttpTestApi> {
    const prisma = await emptyDatabase();
    const app = await createTestApp({ database: true, env: HIGH_LIMITS });
    return new AdminHttpTestApi(app, prisma, await contractChecker());
  }

  async reset(): Promise<void> {
    await truncateAll(this.prisma);
    this.tokens.clear();
    this.answers = [];
    this.route = undefined;
  }

  givenAnAdminUser(): this {
    return this.arrange(async () => {
      const hash = await new Argon2PasswordHasher().hash(ADMIN_USER.password);
      await this.prisma.user.create({
        data: {
          email: ADMIN_USER.email,
          passwordHash: hash,
          displayName: ADMIN_USER.displayName,
          role: 'ADMIN',
        },
      });
      const login = await this.server()
        .post('/v1/auth/login')
        .send({ email: ADMIN_USER.email, password: ADMIN_USER.password });
      this.tokens.set('admin', (login.body as { accessToken: string }).accessToken);
    });
  }

  givenAPlayerUser(): this {
    return this.arrange(async () => {
      const reg = await this.server().post('/v1/auth/register').send(PLAYER_USER);
      this.tokens.set('player', (reg.body as { accessToken: string }).accessToken);
    });
  }

  givenASecondPlayerUser(): this {
    return this.arrange(async () => {
      const reg = await this.server().post('/v1/auth/register').send(SECOND_PLAYER_USER);
      this.tokens.set('player2', (reg.body as { accessToken: string }).accessToken);
    });
  }

  givenSampleGameData(): this {
    return this.arrange(async () => {
      const player = await this.prisma.user.findUniqueOrThrow({
        where: { email: PLAYER_USER.email },
      });
      await this.prisma.level.create({
        data: {
          id: 'fit-hex-901',
          gameId: 'hexa-fit',
          topology: 'hex',
          order: 1,
          version: 1,
          data: { id: 'fit-hex-901' },
        },
      });
      await this.prisma.progress.create({
        data: {
          userId: player.id,
          gameId: 'hexa-fit',
          sections: { hex: { kind: 'levels', levels: {} } },
        },
      });
      await this.prisma.spendEntry.createMany({
        data: [
          {
            userId: player.id,
            id: '11111111-1111-4111-8111-111111111111',
            kind: 'power',
            item: 'hint',
            jars: 20,
            units: 0,
            createdAt: new Date('2026-12-10T10:00:00.000Z'),
          },
          {
            userId: player.id,
            id: '22222222-2222-4222-8222-222222222222',
            kind: 'power',
            item: 'bomb',
            jars: 0,
            units: -1,
            createdAt: new Date('2026-12-10T10:01:00.000Z'),
          },
          {
            userId: player.id,
            id: '33333333-3333-4333-8333-333333333333',
            kind: 'purchase',
            item: 'avatar_fox',
            jars: 50,
            units: 1,
            createdAt: new Date('2026-12-10T10:02:00.000Z'),
          },
        ],
      });
      await this.prisma.bestAttempt.create({
        data: {
          userId: player.id,
          gameId: 'hexa-fit',
          topology: 'hex',
          levelId: 'fit-hex-901',
          stars: 3,
          timeMs: 12000,
          moves: 4,
          achievedAt: new Date('2026-12-10T10:00:00.000Z'),
          rankedStars: 3,
          rankedTimeMs: 12000,
          rankedMoves: 4,
          rankedAchievedAt: new Date('2026-12-10T10:00:00.000Z'),
        },
      });
    });
  }

  givenTwoPlayersInLeaderboard(): this {
    return this.arrange(async () => {
      const p1 = await this.prisma.user.findUniqueOrThrow({ where: { email: PLAYER_USER.email } });
      const p2 = await this.prisma.user.findUniqueOrThrow({
        where: { email: SECOND_PLAYER_USER.email },
      });
      await this.prisma.bestAttempt.createMany({
        data: [
          {
            userId: p1.id,
            gameId: 'hexa-lines',
            topology: 'hex',
            levelId: '',
            score: 500,
            achievedAt: new Date('2026-12-10T09:00:00.000Z'),
            rankedScore: 500,
            rankedAchievedAt: new Date('2026-12-10T09:00:00.000Z'),
          },
          {
            userId: p2.id,
            gameId: 'hexa-lines',
            topology: 'hex',
            levelId: '',
            score: 100,
            achievedAt: new Date('2026-12-10T12:00:00.000Z'),
            rankedScore: 100,
            rankedAchievedAt: new Date('2026-12-10T12:00:00.000Z'),
          },
          {
            userId: p1.id,
            gameId: 'hexa-fit',
            topology: 'hex',
            levelId: 'fit-hex-901',
            stars: 2,
            timeMs: 15000,
            moves: 6,
            achievedAt: new Date('2026-12-10T09:00:00.000Z'),
            rankedStars: 2,
            rankedTimeMs: 15000,
            rankedMoves: 6,
            rankedAchievedAt: new Date('2026-12-10T09:00:00.000Z'),
          },
          {
            userId: p2.id,
            gameId: 'hexa-fit',
            topology: 'hex',
            levelId: 'fit-hex-901',
            stars: 3,
            timeMs: 10000,
            moves: 4,
            achievedAt: new Date('2026-12-10T10:00:00.000Z'),
            rankedStars: 3,
            rankedTimeMs: 10000,
            rankedMoves: 4,
            rankedAchievedAt: new Date('2026-12-10T10:00:00.000Z'),
          },
        ],
      });
    });
  }

  givenTiedPlayersInHexaLines(): this {
    return this.arrange(async () => {
      const p1 = await this.prisma.user.findUniqueOrThrow({ where: { email: PLAYER_USER.email } });
      const p2 = await this.prisma.user.findUniqueOrThrow({
        where: { email: SECOND_PLAYER_USER.email },
      });
      await this.prisma.bestAttempt.createMany({
        data: [
          {
            userId: p2.id,
            gameId: 'hexa-lines',
            topology: 'hex',
            levelId: '',
            score: 500,
            achievedAt: new Date('2026-12-10T08:00:00.000Z'),
            rankedScore: 500,
            rankedAchievedAt: new Date('2026-12-10T08:00:00.000Z'),
          },
          {
            userId: p1.id,
            gameId: 'hexa-lines',
            topology: 'hex',
            levelId: '',
            score: 500,
            achievedAt: new Date('2026-12-10T11:00:00.000Z'),
            rankedScore: 500,
            rankedAchievedAt: new Date('2026-12-10T11:00:00.000Z'),
          },
        ],
      });
    });
  }

  async whenCallingAdminApi(
    path: string,
    contractPath: string,
    caller: 'admin' | 'player' | 'anonymous' | 'invalid-token',
    correlationId?: string,
  ): Promise<void> {
    await this.arranged();
    const token =
      caller === 'admin'
        ? this.tokens.get('admin')
        : caller === 'player'
          ? this.tokens.get('player')
          : caller === 'invalid-token'
            ? 'invalid.jwt.token'
            : undefined;
    const req = this.withToken(this.server().get(path), token);
    if (correlationId !== undefined) req.set('X-Correlation-Id', correlationId);
    const response = await req;
    this.route = ['get', contractPath];
    this.answers = [response];
  }

  async whenOpeningStaticPanel(assetPath: '/admin' | '/admin/styles.css' | '/admin/app.js') {
    await this.arranged();
    const response = await this.server().get(assetPath);
    this.route = undefined;
    this.answers = [response];
  }

  async whenSearchingPlayerProgressAsAdmin(): Promise<void> {
    await this.arranged();
    const player = await this.prisma.user.findUniqueOrThrow({
      where: { email: PLAYER_USER.email },
    });
    const response = await this.withToken(
      this.server().get(`/v1/admin/users/${player.id}/progress`),
      this.tokens.get('admin'),
    );
    this.route = ['get', '/v1/admin/users/{userId}/progress'];
    this.answers = [response];
  }

  thenTheAnswerMeetsTheContract(): void {
    if (this.route === undefined) throw new Error('no contract route recorded');
    this.checked(this.last(), this.route);
  }

  thenTheBodyHasNoSecrets(): void {
    const raw = JSON.stringify(this.last().body);
    expect(raw).not.toContain('passwordHash');
    expect(raw).not.toContain('$argon2');
    expect(raw).not.toContain(ADMIN_USER.email);
    expect(raw).not.toContain(PLAYER_USER.email);
    expect(raw).not.toContain(ADMIN_USER.password);
    expect(raw).not.toContain(PLAYER_USER.password);
  }

  thenTheHeaderIncludes(name: string, pattern: RegExp | string): void {
    const value = this.last().headers[name.toLowerCase()];
    expect(value).toBeDefined();
    if (typeof pattern === 'string') {
      expect(String(value)).toContain(pattern);
    } else {
      expect(String(value)).toMatch(pattern);
    }
  }

  thenTheTextBodyContains(fragment: string): void {
    expect(this.last().text).toContain(fragment);
  }

  thenTheBody<T>(): T {
    return this.last().body as T;
  }
}
