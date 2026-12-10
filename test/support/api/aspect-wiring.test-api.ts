import { expect } from '@jest/globals';
import type { LoggerService } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { UseCase } from '../../../src/common/application/use-case.js';
import { LOGIN_USER, REGISTER_USER } from '../../../src/modules/auth/auth.tokens.js';
import { CHECK_HEALTH } from '../../../src/modules/health/health.tokens.js';
import {
  GET_LEADERBOARD,
  GET_LEADERBOARD_PAGE,
} from '../../../src/modules/leaderboard/leaderboard.tokens.js';
import { LIST_LEVELS, UPSERT_LEVEL } from '../../../src/modules/levels/levels.tokens.js';
import { GET_PROGRESS, SYNC_PROGRESS } from '../../../src/modules/progress/progress.tokens.js';
import { GET_WALLET, RECORD_SPENDS } from '../../../src/modules/wallet/wallet.tokens.js';
import { createTestApp } from '../test-app.js';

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

/** The use cases of the API by the name they log with, and the token the controllers inject. */
const USE_CASES: Readonly<Record<string, symbol>> = {
  RegisterUser: REGISTER_USER,
  Login: LOGIN_USER,
  CheckHealth: CHECK_HEALTH,
  ListLevels: LIST_LEVELS,
  UpsertLevel: UPSERT_LEVEL,
  GetProgress: GET_PROGRESS,
  SyncProgress: SYNC_PROGRESS,
  GetLeaderboard: GET_LEADERBOARD,
  GetLeaderboardPage: GET_LEADERBOARD_PAGE,
  GetWallet: GET_WALLET,
  RecordSpends: RECORD_SPENDS,
};

/**
 * The use cases as the composition root wires them (D-42, D-231, ARQ-03-API §4): the real `AppModule`, without
 * a database. A `when…` runs every use case the controllers receive with an empty input, which is enough to reach
 * its aspects whatever the use case does with it; `then…` reads what their log shows. It hides `createTestApp`
 * and the injection tokens. The seed's `PublishBundledLevels` is not in `AppModule`; its module wraps it the same.
 */
export class AspectWiringTestApi {
  private constructor(
    private readonly app: NestExpressApplication,
    private readonly sink: LogSink,
  ) {}

  static async start(): Promise<AspectWiringTestApi> {
    const sink = new LogSink();
    return new AspectWiringTestApi(await createTestApp({ useCaseLog: sink }), sink);
  }

  static useCaseNames(): string[] {
    return Object.keys(USE_CASES);
  }

  async close(): Promise<void> {
    await this.app.close();
  }

  async whenEveryUseCaseRuns(): Promise<void> {
    for (const token of Object.values(USE_CASES)) {
      const useCase = this.app.get<UseCase<unknown, unknown>>(token);
      await useCase.execute({}).catch(() => undefined);
    }
  }

  thenItLogged(useCase: string): void {
    expect(this.sink.lines.some((line) => line.startsWith(`${useCase} started`))).toBe(true);
  }

  thenItWasMeasured(useCase: string): void {
    expect(this.sink.lines.some((line) => line.startsWith(`${useCase} took `))).toBe(true);
  }

  thenItWasNotMeasured(useCase: string): void {
    expect(this.sink.lines.some((line) => line.startsWith(`${useCase} took `))).toBe(false);
  }
}
