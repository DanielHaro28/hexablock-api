import type {
  ILogBufferReader,
  ILogBufferWriter,
  LogBufferQuery,
  LogBufferSnapshot,
  LogEntry,
  NewLogEntry,
} from '../application/log-buffer.js';

const DEFAULT_CAPACITY = 500;
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 200;

/**
 * Fixed-capacity in-memory ring buffer of recent API log entries (issue #125).
 * Entries are returned newest-first and filtered without mutating stored items.
 */
export class InMemoryLogBuffer implements ILogBufferWriter, ILogBufferReader {
  private readonly entries: LogEntry[] = [];
  private nextId = 1;

  constructor(private readonly capacity: number = DEFAULT_CAPACITY) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError('InMemoryLogBuffer capacity must be a positive integer');
    }
  }

  append(entry: NewLogEntry): void {
    const item: LogEntry = {
      id: this.nextId++,
      timestamp: entry.timestamp ?? new Date().toISOString(),
      level: entry.level,
      source: entry.source,
      message: entry.message,
      correlationId: entry.correlationId,
    };
    if (this.entries.length >= this.capacity) {
      this.entries.shift();
    }
    this.entries.push(item);
  }

  query(filter: LogBufferQuery): LogBufferSnapshot {
    const limit = clampLimit(filter.limit);
    const correlationFilter = normalizeFilter(filter.correlationId);
    const textFilter = normalizeFilter(filter.q);

    const matched: LogEntry[] = [];
    for (let i = this.entries.length - 1; i >= 0 && matched.length < limit; i--) {
      const entry = this.entries[i]!;
      if (filter.level !== undefined && entry.level !== filter.level) continue;
      if (
        correlationFilter !== undefined &&
        !(entry.correlationId ?? '').toLowerCase().includes(correlationFilter)
      ) {
        continue;
      }
      if (textFilter !== undefined && !matchesText(entry, textFilter)) {
        continue;
      }
      matched.push(entry);
    }

    return {
      items: matched,
      totalBuffered: this.entries.length,
      capacity: this.capacity,
    };
  }
}

function clampLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.trunc(limit)));
}

function normalizeFilter(value: string | undefined): string | undefined {
  const trimmed = value?.trim().toLowerCase();
  return trimmed === undefined || trimmed.length === 0 ? undefined : trimmed;
}

function matchesText(entry: LogEntry, needle: string): boolean {
  return (
    entry.message.toLowerCase().includes(needle) ||
    entry.source.toLowerCase().includes(needle) ||
    (entry.correlationId ?? '').toLowerCase().includes(needle)
  );
}
