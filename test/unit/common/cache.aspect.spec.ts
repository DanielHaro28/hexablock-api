import { describe, expect, it } from '@jest/globals';
import { CacheAspect } from '../../../src/common/application/aspects/cache.aspect.js';
import type { UseCase } from '../../../src/common/application/use-case.js';
import { FakeClock } from '../../support/fake-clock.js';

/** A use case that counts its runs and answers what it was asked plus the run number. */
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

function build(maxEntries = 100) {
  const inner = new CountingUseCase();
  const clock = new FakeClock(new Date('2026-11-28T12:00:00Z'));
  const cached = new CacheAspect(inner, clock, { ttlSeconds: 30, maxEntries });
  return { inner, clock, cached };
}

describe('D-42 · CacheAspect', () => {
  it('should_answer_from_the_cache_when_the_same_input_comes_again_within_the_time', async () => {
    // Arrange
    const { inner, clock, cached } = build();
    await cached.execute({ key: 'a' });
    clock.advanceSeconds(29);

    // Act
    const answer = await cached.execute({ key: 'a' });

    // Assert
    expect(answer).toBe('a#1');
    expect(inner.runs).toBe(1);
  });

  it('should_run_the_use_case_again_when_the_time_has_passed', async () => {
    // Arrange
    const { inner, clock, cached } = build();
    await cached.execute({ key: 'a' });
    clock.advanceSeconds(30);

    // Act
    const answer = await cached.execute({ key: 'a' });

    // Assert
    expect(answer).toBe('a#2');
    expect(inner.runs).toBe(2);
  });

  it('should_keep_one_answer_per_input_when_the_inputs_differ', async () => {
    // Arrange
    const { inner, cached } = build();

    // Act
    const a = await cached.execute({ key: 'a' });
    const b = await cached.execute({ key: 'b' });

    // Assert
    expect([a, b]).toEqual(['a#1', 'b#2']);
    expect(inner.runs).toBe(2);
  });

  it('should_run_the_use_case_once_when_the_same_input_arrives_twice_at_the_same_time', async () => {
    // Arrange
    const { inner, cached } = build();

    // Act
    const answers = await Promise.all([cached.execute({ key: 'a' }), cached.execute({ key: 'a' })]);

    // Assert
    expect(answers).toEqual(['a#1', 'a#1']);
    expect(inner.runs).toBe(1);
  });

  it('should_not_keep_an_error_when_the_use_case_fails', async () => {
    // Arrange
    const { inner, cached } = build();
    inner.failNext = true;
    await expect(cached.execute({ key: 'a' })).rejects.toThrow('the database is down');

    // Act
    const answer = await cached.execute({ key: 'a' });

    // Assert
    expect(answer).toBe('a#2');
  });

  it('should_forget_the_oldest_answer_when_the_cache_is_full', async () => {
    // Arrange: room for two answers
    const { inner, cached } = build(2);
    await cached.execute({ key: 'a' });
    await cached.execute({ key: 'b' });

    // Act
    await cached.execute({ key: 'c' });
    await cached.execute({ key: 'a' });

    // Assert: `a` was forgotten, so it ran again
    expect(inner.runs).toBe(4);
  });
});
