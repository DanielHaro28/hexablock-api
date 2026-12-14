import { expect } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Argon2PasswordHasher } from '../../../src/modules/auth/infrastructure/argon2-password-hasher.js';
import type { PrismaClient } from '../../../src/prisma/generated/client.js';
import { createTestApp } from '../test-app.js';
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

/**
 * E2E Testing API for the read-only Admin Panel (`GET /admin*` and `GET /v1/admin/*`, issue #125, D-231).
 */
export class AdminHttpTestApi extends HttpTestApi<PrismaClient> {
  private readonly tokens = new Map<'admin' | 'player', string>();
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
    const app = await createTestApp(HIGH_LIMITS);
    return new AdminHttpTestApi(app, prisma, await contractChecker());
  }

  async reset(): Promise<void> {
    await this.clearDatabase();
    this.tokens.clear();
    this.resetRequests();
    this.route = undefined;
  }

  givenAnAdminUser(): this {
    return this.queue(async () => {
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
    return this.queue(async () => {
      const reg = await this.server().post('/v1/auth/register').send(PLAYER_USER);
      this.tokens.set('player', (reg.body as { accessToken: string }).accessToken);
    });
  }

  givenSampleGameData(): this {
    return this.queue(async () => {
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
      await this.prisma.spendEntry.create({
        data: {
          userId: player.id,
          id: '11111111-1111-4111-8111-111111111111',
          kind: 'power',
          item: 'hint',
          jars: 20,
          units: 1,
          createdAt: new Date('2026-12-10T10:00:00.000Z'),
        },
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
    this.record(response);
  }

  async whenOpeningStaticPanel(assetPath: '/admin' | '/admin/styles.css' | '/admin/app.js') {
    await this.arranged();
    const response = await this.server().get(assetPath);
    this.route = undefined;
    this.record(response);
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
    this.record(response);
  }

  thenTheAnswerMeetsTheContract(): void {
    if (this.route === undefined) throw new Error('no contract route recorded');
    const [method, path] = this.route;
    this.contract.assertMatches(method, path, this.last());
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
