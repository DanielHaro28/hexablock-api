import { expect } from '@jest/globals';
import type { UseCase } from '../../../src/common/application/use-case.js';
import { UseCaseAspects } from '../../../src/common/config/use-case-aspects.js';
import { FakeClock } from '../fake-clock.js';
import { RecordingLogger, type LogLevel } from '../recording-logger.js';
import { RecordingMetrics } from '../recording-metrics.js';

/** What a sign-in sends: the fields a log must never show (SEC-WEB-06). */
interface SignIn {
  readonly email: string;
  readonly password: string;
}

/** A sign-in use case that takes the time the test chooses, on the fake clock, and answers a token or fails. */
class TimedSignIn implements UseCase<SignIn, { token: string }> {
  milliseconds = 0;
  failure: Error | undefined;
  runs = 0;

  constructor(private readonly clock: FakeClock) {}

  execute(_input: SignIn): Promise<{ token: string }> {
    this.runs += 1;
    this.clock.advanceMilliseconds(this.milliseconds);
    if (this.failure !== undefined) return Promise.reject(this.failure);
    return Promise.resolve({ token: AspectsTestApi.token });
  }
}

/**
 * A use case wrapped with its aspects, as a test sees it (D-42, D-231, ESTRATEGIA-PRUEBAS §5.1): what it answers,
 * what it logs and what it measures.
 *
 * `given…` chooses how long the use case takes, whether it fails, the budget and whether its input is logged,
 * and returns this API so the calls chain; a single `when…` wraps it as the composition root does
 * (`UseCaseAspects`) and runs it; `then…` checks what is visible from outside: the answer, the lines of the log
 * and the measures. Never which aspect does what, which is their structure.
 *
 * The use case signs in `player@example.test` with a password and answers a token, so a test can show that the
 * log hides them. It runs on a `FakeClock`, so no test waits.
 */
export class AspectsTestApi {
  static readonly email = 'player@example.test';
  static readonly password = 'a long passphrase of mine';
  static readonly token = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEifQ.c2lnbmF0dXJl';
  static readonly name = 'Login';

  private readonly clock = new FakeClock(new Date('2026-12-09T12:00:00Z'));
  private readonly logger = new RecordingLogger();
  private readonly metrics = new RecordingMetrics();
  private readonly useCase = new TimedSignIn(this.clock);
  private budgetMilliseconds = 500;
  private logInput = true;
  private answer: unknown;
  private error: unknown;

  givenTheUseCaseTakes(milliseconds: number): this {
    this.useCase.milliseconds = milliseconds;
    return this;
  }

  givenTheUseCaseFailsWith(error: Error): this {
    this.useCase.failure = error;
    return this;
  }

  givenABudgetOf(milliseconds: number): this {
    this.budgetMilliseconds = milliseconds;
    return this;
  }

  /** As in production, where the log leaves out debug lines. */
  givenDebugLinesAreNotWritten(): this {
    this.logger.debugEnabled = false;
    return this;
  }

  givenTheLogIsBroken(): this {
    this.logger.broken = true;
    return this;
  }

  givenTheMetricsAreBroken(): this {
    this.metrics.broken = true;
    return this;
  }

  /** As the use cases of `/v1/auth/*` (SEC-WEB-06). */
  givenItsInputIsNeverLogged(): this {
    this.logInput = false;
    return this;
  }

  /** Runs the use case as every use case of the API runs: logged. */
  async whenItRunsLogged(): Promise<void> {
    await this.run(
      this.aspects().logged(AspectsTestApi.name, this.useCase, { logInput: this.logInput }),
    );
  }

  /** Runs the use case as `SyncProgress` and `GetLeaderboard` run: measured and logged. */
  async whenItRunsMeasured(): Promise<void> {
    await this.run(this.aspects().measured(AspectsTestApi.name, this.useCase));
  }

  thenItAnswersWhatTheUseCaseAnswered(): void {
    expect(this.error).toBeUndefined();
    expect(this.answer).toEqual({ token: AspectsTestApi.token });
  }

  thenTheSameErrorReachesTheCaller(expected: Error): void {
    expect(this.error).toBe(expected);
  }

  thenTheLogIs(...lines: readonly { level: LogLevel; message: string }[]): void {
    expect(this.logger.lines.map(({ level, message }) => ({ level, message }))).toEqual(lines);
  }

  thenALineSays(level: LogLevel, message: string, data: Record<string, unknown>): void {
    expect(this.logger.lines).toContainEqual({ level, message, data });
  }

  thenTheStartLineHasNoData(): void {
    expect(this.logger.lines[0]?.data).toBeUndefined();
  }

  thenTheLogNeverShows(...secrets: readonly string[]): void {
    const text = this.logger.text();
    for (const secret of secrets) expect(text).not.toContain(secret);
  }

  thenTheMeasureIs(milliseconds: number): void {
    expect(this.metrics.durations).toEqual([{ name: AspectsTestApi.name, milliseconds }]);
  }

  thenNothingWasMeasured(): void {
    expect(this.metrics.durations).toEqual([]);
  }

  thenItIsReportedOverBudget(milliseconds: number): void {
    expect(this.metrics.overBudget).toEqual([
      { name: AspectsTestApi.name, milliseconds, budgetMilliseconds: this.budgetMilliseconds },
    ]);
  }

  thenNothingIsOverBudget(): void {
    expect(this.metrics.overBudget).toEqual([]);
  }

  private aspects(): UseCaseAspects {
    return new UseCaseAspects(this.logger, this.metrics, this.clock, this.budgetMilliseconds);
  }

  private async run(useCase: UseCase<SignIn, { token: string }>): Promise<void> {
    try {
      this.answer = await useCase.execute({
        email: AspectsTestApi.email,
        password: AspectsTestApi.password,
      });
    } catch (error) {
      this.error = error;
    }
  }
}
