import { createServer, type Server, type Socket } from 'node:net';
import { expect } from '@jest/globals';
import type { AppConfig } from '../../../src/common/config/app-config.js';
import { PrismaHealthProbe } from '../../../src/modules/health/infrastructure/prisma-health-probe.js';
import { PrismaService } from '../../../src/prisma/prisma.service.js';

/** Nothing listens on port 1. */
const UNREACHABLE = 'postgresql://nobody:nothing@127.0.0.1:1/none';

/**
 * `PrismaHealthProbe` against a real database, one nobody listens to, or one that accepts and stays silent, as a
 * test sees it (RF-92, D-231, ESTRATEGIA-PRUEBAS §5.1). It reads no table, so it does not empty the database.
 *
 * `given…` chooses the database and how long the probe waits, and returns this API so the calls chain; a single
 * `when…` asks the probe once; `then…` checks the answer and how long it took. It hides the connections, the
 * silent server and the construction of the probe.
 */
export class HealthProbeTestApi {
  private static readonly connections: PrismaService[] = [];
  private databaseUrl = process.env.DATABASE_URL ?? '';
  private silent = false;
  private timeoutMs: number | undefined;
  private available: boolean | undefined;
  private startedAt = 0;

  static start(): HealthProbeTestApi {
    return new HealthProbeTestApi();
  }

  static async close(): Promise<void> {
    const connections = HealthProbeTestApi.connections.splice(0);
    await Promise.all(connections.map((connection) => connection.$disconnect()));
  }

  /** The PostgreSQL of the tests (DATABASE_URL). */
  givenTheTestDatabase(): this {
    this.databaseUrl = process.env.DATABASE_URL ?? '';
    return this;
  }

  givenADatabaseNobodyListensTo(): this {
    this.databaseUrl = UNREACHABLE;
    return this;
  }

  /** A server that accepts the TCP connection and stays silent, like a host that drops packets. */
  givenADatabaseThatAcceptsButNeverAnswers(): this {
    this.silent = true;
    return this;
  }

  givenTheProbeWaitsAtMost(timeoutMs: number): this {
    this.timeoutMs = timeoutMs;
    return this;
  }

  async whenTheProbeChecksTheDatabase(): Promise<void> {
    if (!this.silent) {
      this.available = await this.probe(this.databaseUrl).isDatabaseAvailable();
      return;
    }
    const sockets: Socket[] = [];
    const server: Server = createServer((socket) => sockets.push(socket));
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address() as { port: number };
    const probe = this.probe(`postgresql://nobody:nothing@127.0.0.1:${port}/none`);
    this.startedAt = Date.now();
    this.available = await probe.isDatabaseAvailable();
    sockets.forEach((socket) => socket.destroy());
    await new Promise((done) => server.close(done));
  }

  thenItReportsAvailable(): void {
    expect(this.available).toBe(true);
  }

  thenItReportsNotAvailable(): void {
    expect(this.available).toBe(false);
  }

  /** From the moment the probe was asked until now. */
  thenItAnsweredWithin(ms: number): void {
    expect(Date.now() - this.startedAt).toBeLessThan(ms);
  }

  /** A probe over a new connection to `databaseUrl`; only `databaseUrl` matters to the connection. */
  private probe(databaseUrl: string): PrismaHealthProbe {
    const connection = new PrismaService({ databaseUrl } as AppConfig);
    HealthProbeTestApi.connections.push(connection);
    return new PrismaHealthProbe(connection, this.timeoutMs);
  }
}
