import { AsyncLocalStorage } from 'node:async_hooks';

interface RequestStore {
  readonly correlationId: string;
}

const storage = new AsyncLocalStorage<RequestStore>();

/**
 * The correlation id of the request being served, kept in Node's `AsyncLocalStorage` (D-248). The HTTP layer
 * opens it around each handler and the logger adapter reads it, so the use cases and their aspects (layer 2)
 * log it without receiving it.
 */
export const RequestContext = {
  /** Runs `work` with `correlationId` as the id of the request; everything it starts, even later, sees it. */
  run<T>(correlationId: string, work: () => T): T {
    return storage.run({ correlationId }, work);
  },

  /** The id of the request being served, or `undefined` outside a request (the seed, the startup). */
  correlationId(): string | undefined {
    return storage.getStore()?.correlationId;
  },
};
