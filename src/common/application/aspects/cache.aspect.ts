import type { IClock } from '../clock.js';
import type { UseCase } from '../use-case.js';

export interface CacheOptions<I> {
  /** How long an answer is kept. */
  readonly ttlSeconds: number;
  /** The most answers kept at once; when full, the oldest one is forgotten, so memory stays bounded. */
  readonly maxEntries: number;
  /** The key of an input. Default: its JSON, so two inputs with the same values share an answer. */
  readonly key?: (input: I) => string;
}

interface Entry<O> {
  readonly expiresAt: number;
  readonly answer: Promise<O>;
}

/**
 * Proxy that keeps the answers of a use case for some seconds (D-42, ARQ-03-API §4). Only for use cases whose answer
 * is the same for every caller and may be a few seconds old, like the page of a ranking: the answer is shared, so it
 * must not be changed by whoever gets it. Two equal inputs at the same time run the use case once; a failure is not
 * kept, so the next call tries again.
 */
export class CacheAspect<I, O> implements UseCase<I, O> {
  private readonly entries = new Map<string, Entry<O>>();
  private readonly key: (input: I) => string;

  constructor(
    private readonly inner: UseCase<I, O>,
    private readonly clock: IClock,
    private readonly options: CacheOptions<I>,
  ) {
    this.key = options.key ?? ((input) => JSON.stringify(input));
  }

  execute(input: I): Promise<O> {
    const key = this.key(input);
    const now = this.clock.now().getTime();
    const cached = this.entries.get(key);
    if (cached !== undefined && cached.expiresAt > now) return cached.answer;

    this.entries.delete(key);
    const answer = this.inner.execute(input);
    this.entries.set(key, { expiresAt: now + this.options.ttlSeconds * 1000, answer });
    answer.catch(() => {
      // Only forget it if it is still this answer, not a newer one
      if (this.entries.get(key)?.answer === answer) this.entries.delete(key);
    });
    this.forgetTheOldest();
    return answer;
  }

  /** A `Map` iterates in insertion order, so the first keys are the oldest. */
  private forgetTheOldest(): void {
    for (const key of this.entries.keys()) {
      if (this.entries.size <= this.options.maxEntries) return;
      this.entries.delete(key);
    }
  }
}
