import { describe, expect, it } from '@jest/globals';
import { InMemoryLogBuffer } from '../../../src/common/infrastructure/in-memory-log-buffer.js';

describe('SEC-WEB-06 · InMemoryLogBuffer', () => {
  it('should_return_newest_entries_first_and_evict_oldest_when_capacity_is_exceeded', () => {
    // Arrange
    const buffer = new InMemoryLogBuffer(3);
    buffer.append({ level: 'log', source: 'Access', message: 'first', correlationId: 'c1' });
    buffer.append({ level: 'warn', source: 'Access', message: 'second', correlationId: 'c2' });
    buffer.append({ level: 'error', source: 'Access', message: 'third', correlationId: 'c3' });
    buffer.append({ level: 'log', source: 'UseCase', message: 'fourth', correlationId: 'c4' });

    // Act
    const snapshot = buffer.query({ limit: 10 });

    // Assert
    expect(snapshot.capacity).toBe(3);
    expect(snapshot.totalBuffered).toBe(3);
    expect(snapshot.items.map((item) => item.message)).toEqual(['fourth', 'third', 'second']);
  });

  it('should_filter_by_level_correlation_id_and_text_when_query_filters_are_given', () => {
    // Arrange
    const buffer = new InMemoryLogBuffer(10);
    buffer.append({
      level: 'log',
      source: 'Access',
      message: 'GET /health 200 1ms',
      correlationId: 'req-111',
    });
    buffer.append({
      level: 'error',
      source: 'ExceptionFilter',
      message: 'Unexpected error',
      correlationId: 'req-222',
    });
    buffer.append({
      level: 'error',
      source: 'Access',
      message: 'POST /v1/progress 500 9ms',
      correlationId: 'req-222',
    });

    // Act
    const byError = buffer.query({ level: 'error' });
    const byCorrelation = buffer.query({ correlationId: 'REQ-222', q: 'progress' });

    // Assert
    expect(byError.items).toHaveLength(2);
    expect(byCorrelation.items).toHaveLength(1);
    expect(byCorrelation.items[0]?.source).toBe('Access');
  });

  it('should_throw_when_capacity_is_not_a_positive_integer', () => {
    // Act
    const createZero = () => new InMemoryLogBuffer(0);
    const createNegative = () => new InMemoryLogBuffer(-5);

    // Assert
    expect(createZero).toThrow(RangeError);
    expect(createNegative).toThrow(RangeError);
  });
});
