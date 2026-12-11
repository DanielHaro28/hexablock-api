import { expect } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaClient } from '../../../src/prisma/generated/client.js';
import { createContractChecker } from '../contract.js';
import { createTestPrisma, truncateAll } from '../test-database.js';

export type ContractChecker = Awaited<ReturnType<typeof createContractChecker>>;

/** A route of the contract, to check an answer against it. */
export type ContractRoute = readonly ['get' | 'post' | 'put', string];

/** Rate limits high enough for any number of requests. */
export const HIGH_LIMITS: Readonly<Record<string, string>> = {
  THROTTLE_AUTH_LIMIT: '1000',
  THROTTLE_LIMIT: '1000',
};

let contract: Promise<ContractChecker> | undefined;

/** The checker of the contract, built once for every test of the file. */
export function contractChecker(): Promise<ContractChecker> {
  contract ??= createContractChecker();
  return contract;
}

/** A client of the test database, already emptied. */
export async function emptyDatabase(): Promise<PrismaClient> {
  const prisma = createTestPrisma();
  await truncateAll(prisma);
  return prisma;
}

/**
 * What every HTTP Testing API shares (D-231): the real app, the test database if it has one, the contract checker,
 * the answers of the last `when…` and the queue of `given…` steps that a `when…` runs first ({@link arranged}).
 */
export abstract class HttpTestApi<Database extends PrismaClient | undefined = undefined> {
  /** The answers of the last `when…`, in order. */
  protected answers: request.Response[] = [];
  private readonly arrangement: (() => Promise<void>)[] = [];

  protected constructor(
    protected readonly app: NestExpressApplication,
    protected readonly prisma: Database,
    private readonly checker?: ContractChecker,
  ) {}

  async close(): Promise<void> {
    await this.app.close();
    await this.prisma?.$disconnect();
  }

  thenTheAnswerIs(status: number): void {
    expect(this.last().status).toBe(status);
  }

  thenTheProblemCodeIs(code: string): void {
    expect((this.last().body as { code: string }).code).toBe(code);
  }

  thenTheProblemIs(status: number, code: string): void {
    const answer = this.last();
    expect(answer.status).toBe(status);
    expect((answer.body as { code: string }).code).toBe(code);
  }

  protected get contract(): ContractChecker {
    if (this.checker === undefined) throw new Error('this Testing API has no contract checker');
    return this.checker;
  }

  protected server(): ReturnType<typeof request> {
    return request(this.app.getHttpServer());
  }

  /** The request with `Authorization: Bearer <token>`, or as it is without a token. */
  protected withToken(call: request.Test, token: string | undefined): request.Test {
    return token === undefined ? call : call.set('Authorization', `Bearer ${token}`);
  }

  /** Checks the answer against `docs/contracts/openapi.yaml` for the route and returns it. */
  protected checked(response: request.Response, [method, path]: ContractRoute): request.Response {
    expect(
      this.contract.check(method, path, {
        status: response.status,
        headers: response.headers,
        body: response.body,
      }),
    ).toEqual([]);
    return response;
  }

  /** The answer of the `when…` (the last one, if it sent several). */
  protected last(): request.Response {
    const answer = this.answers.at(-1);
    if (answer === undefined) throw new Error('no request was sent');
    return answer;
  }

  /** Queues a step of a `given…`; the next `when…` runs it with {@link arranged}. */
  protected arrange(step: () => Promise<void>): this {
    this.arrangement.push(step);
    return this;
  }

  protected async arranged(): Promise<void> {
    for (const step of this.arrangement.splice(0)) await step();
  }
}
