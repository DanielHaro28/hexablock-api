import { expect } from '@jest/globals';
import { CacheAspect } from '../../../src/common/application/aspects/cache.aspect.js';
import type { UseCase } from '../../../src/common/application/use-case.js';
import { FakeClock } from '../fake-clock.js';

/** A use case that counts its runs and answers what it was asked plus the run number, as `a#1`. */
class CountingUseCase implements UseCase<{ key: string }, string> {
  runs = 0;
  failNext = false;

  execute(input: { key: string }): Promise<string> {
    this.runs += 1;
    if (this.failNext) {
      this.failNext = false;
      return Promise.reject(new Error('the database is down'));
    }
    return Promise.resolve(`${input.key}#${this.runs}`);
  }
}

/**
 * A use case behind `CacheAspect`, as a test sees it (D-42, D-231): what it answers and how many times the use
 * case really ran.
 *
 * `given…` chooses the room of the cache, the calls made before and the time that passes between them, and
 * returns this API so the calls chain; a single `when…` asks for one or more inputs, one after the other or at
 * the same time; `then…` reads the answers and the runs. Answers last 30 seconds, on a `FakeClock`.
 */
export class CacheTestApi {
  private readonly inner = new CountingUseCase();
  private readonly clock = new FakeClock(new Date('2026-11-28T12:00:00Z'));
  private maxEntries = 100;
  private aspect: CacheAspect<{ key: string }, string> | undefined;
  private readonly earlier: Promise<string>[] = [];
  private earlierFailure: unknown;
  private answers: string[] = [];

  /** Must come first: the cache is built on the first call. */
  givenRoomFor(answers: number): this {
    this.maxEntries = answers;
    return this;
  }

  givenItWasAskedFor(key: string): this {
    this.earlier.push(this.cached().execute({ key }));
    return this;
  }

  givenTheUseCaseFailsTheNextTime(): this {
    this.inner.failNext = true;
    return this;
  }

  givenSecondsPass(seconds: number): this {
    this.clock.advanceSeconds(seconds);
    return this;
  }

  /** Asks for each key after the answer of the one before. */
  async whenItIsAskedFor(...keys: string[]): Promise<void> {
    await this.settleTheEarlierCalls();
    for (const key of keys) this.answers.push(await this.cached().execute({ key }));
  }

  /** Asks for every key at once, before any answer arrives. */
  async whenItIsAskedAtTheSameTimeFor(...keys: string[]): Promise<void> {
    await this.settleTheEarlierCalls();
    this.answers = await Promise.all(keys.map((key) => this.cached().execute({ key })));
  }

  thenTheAnswerIs(answer: string): void {
    expect(this.answers.at(-1)).toBe(answer);
  }

  thenTheAnswersAre(...answers: string[]): void {
    expect(this.answers).toEqual(answers);
  }

  thenTheUseCaseRan(times: number): void {
    expect(this.inner.runs).toBe(times);
  }

  thenTheEarlierCallFailedWith(message: string): void {
    expect(this.earlierFailure).toBeInstanceOf(Error);
    expect((this.earlierFailure as Error).message).toContain(message);
  }

  private cached(): CacheAspect<{ key: string }, string> {
    this.aspect ??= new CacheAspect(this.inner, this.clock, {
      ttlSeconds: 30,
      maxEntries: this.maxEntries,
    });
    return this.aspect;
  }

  private async settleTheEarlierCalls(): Promise<void> {
    for (const call of this.earlier) {
      await call.catch((error: unknown) => {
        this.earlierFailure = error;
      });
    }
  }
}
