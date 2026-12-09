import { expect } from '@jest/globals';
import type { LoggerService } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaClient } from '../../../src/prisma/generated/client.js';
import { createTestApp } from '../test-app.js';
import { createTestPrisma, truncateAll } from '../test-database.js';

/** A Nest `LoggerService` that keeps the text of every line of the use cases. */
class LogSink implements LoggerService {
  readonly lines: string[] = [];

  log(text: string): void {
    this.lines.push(text);
  }

  warn(text: string): void {
    this.lines.push(text);
  }

  debug(text: string): void {
    this.lines.push(text);
  }

  error(text: string): void {
    this.lines.push(text);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * The log of the use cases as it leaves the real API, over HTTP and PostgreSQL (D-42, D-231, D-248,
 * SEC-WEB-06). It hides `createTestApp`, `supertest` and the database: `given…` prepares the database, a single
 * `when…` sends one request, and `then…` reads the answer and the lines the use cases logged.
 */
export class UseCaseLogHttpTestApi {
  private answer: request.Response | undefined;

  private constructor(
    private readonly app: NestExpressApplication,
    private readonly prisma: PrismaClient,
    private readonly sink: LogSink,
  ) {}

  /** Starts the API on an empty database. Close it with {@link close}. */
  static async start(): Promise<UseCaseLogHttpTestApi> {
    const prisma = createTestPrisma();
    await truncateAll(prisma);
    const sink = new LogSink();
    const app = await createTestApp({ database: true, useCaseLog: sink });
    return new UseCaseLogHttpTestApi(app, prisma, sink);
  }

  async close(): Promise<void> {
    await this.app.close();
    await this.prisma.$disconnect();
  }

  async whenSomeoneSignsInWith(email: string, password: string): Promise<void> {
    this.answer = await request(this.app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email, password });
  }

  async whenTheHealthIsChecked(): Promise<void> {
    this.answer = await request(this.app.getHttpServer()).get('/health');
  }

  thenTheAnswerIs(status: number): void {
    expect(this.answer?.status).toBe(status);
  }

  /** The lines of `useCase`, in order, without the correlation id. */
  thenTheUseCaseLogged(useCase: string, ...messages: readonly RegExp[]): void {
    const lines = this.linesOf(useCase).map((line) => line.replace(/ instance=\S+$/, ''));
    expect(lines).toHaveLength(messages.length);
    messages.forEach((message, index) => expect(lines[index]).toMatch(message));
  }

  /** Every line of `useCase` carries the id the error answer shows as `instance` (`urn:uuid:<id>`). */
  thenItsLinesCarryTheIdOfTheErrorAnswer(useCase: string): void {
    const instance = (this.answer?.body as { instance?: string } | undefined)?.instance ?? '';
    const id = instance.replace(/^urn:uuid:/, '');
    expect(id).toMatch(UUID);
    for (const line of this.linesOf(useCase)) expect(line.endsWith(` instance=${id}`)).toBe(true);
  }

  /** Every line of `useCase` carries the same correlation id, a fresh UUID. */
  thenItsLinesCarryOneCorrelationId(useCase: string): void {
    const ids = new Set(this.linesOf(useCase).map((line) => /instance=(\S+)$/.exec(line)?.[1]));
    expect(ids.size).toBe(1);
    expect([...ids][0]).toMatch(UUID);
  }

  thenTheLogNeverShows(...secrets: readonly string[]): void {
    const text = this.sink.lines.join('\n');
    for (const secret of secrets) expect(text).not.toContain(secret);
  }

  private linesOf(useCase: string): string[] {
    const lines = this.sink.lines.filter((line) => line.startsWith(`${useCase} `));
    expect(lines.length).toBeGreaterThan(0);
    return lines;
  }
}
