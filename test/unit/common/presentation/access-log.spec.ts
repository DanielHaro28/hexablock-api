import { EventEmitter } from 'node:events';
import { describe, expect, it, jest } from '@jest/globals';
import type { NextFunction, Response } from 'express';
import {
  accessLogMiddleware,
  type AccessLogger,
} from '../../../../src/common/presentation/access-log.js';
import type { CorrelatedRequest } from '../../../../src/common/presentation/correlation-id.js';

interface RecordedCalls {
  log: string[];
  warn: string[];
  error: string[];
}

function createRecordingLogger(): { logger: AccessLogger; calls: RecordedCalls } {
  const calls: RecordedCalls = { log: [], warn: [], error: [] };
  return {
    logger: {
      log: (message) => calls.log.push(message),
      warn: (message) => calls.warn.push(message),
      error: (message) => calls.error.push(message),
    },
    calls,
  };
}

function createFakeResponse(statusCode: number): Response & EventEmitter {
  const emitter = new EventEmitter() as Response & EventEmitter;
  emitter.statusCode = statusCode;
  return emitter;
}

describe('SEC-WEB-06 · accessLogMiddleware', () => {
  it('should_log_info_with_method_path_status_duration_and_correlation_id_when_response_is_2xx', () => {
    // Arrange
    const { logger, calls } = createRecordingLogger();
    const middleware = accessLogMiddleware(logger);
    const req = {
      method: 'GET',
      path: '/health',
      correlationId: 'corr-123',
    } as CorrelatedRequest;
    const res = createFakeResponse(200);
    const next = jest.fn() as unknown as NextFunction;

    // Act
    middleware(req, res, next);
    res.emit('finish');

    // Assert
    expect(next).toHaveBeenCalledTimes(1);
    expect(calls.log).toHaveLength(1);
    expect(calls.log[0]).toMatch(/^GET \/health 200 \d+ms instance=corr-123$/);
    expect(calls.warn).toEqual([]);
    expect(calls.error).toEqual([]);
  });

  it('should_log_warn_for_401_403_and_429_and_error_for_5xx_when_request_fails', () => {
    // Arrange
    const { logger, calls } = createRecordingLogger();
    const middleware = accessLogMiddleware(logger);
    const req = { method: 'POST', path: '/v1/auth/login' } as CorrelatedRequest;

    // Act
    for (const status of [401, 403, 429, 500]) {
      const res = createFakeResponse(status);
      middleware(req, res, (() => undefined) as NextFunction);
      res.emit('finish');
    }

    // Assert
    expect(calls.log).toEqual([]);
    expect(calls.warn).toHaveLength(3);
    expect(calls.warn[0]).toContain('401');
    expect(calls.warn[1]).toContain('403');
    expect(calls.warn[2]).toContain('429');
    expect(calls.error).toHaveLength(1);
    expect(calls.error[0]).toContain('500');
  });

  it('should_never_log_request_body_headers_or_query_string_when_auth_request_arrives', () => {
    // Arrange
    const { logger, calls } = createRecordingLogger();
    const middleware = accessLogMiddleware(logger);
    const secretPassword = 'correct horse battery staple';
    const secretToken = 'eyJhbGciOiJIUzI1NiJ9.secret-payload.sig';
    const req = {
      method: 'POST',
      path: '/v1/auth/login',
      correlationId: 'corr-456',
      body: { email: 'user@example.com', password: secretPassword, token: secretToken },
      headers: { authorization: `Bearer ${secretToken}` },
      query: { token: secretToken },
    } as unknown as CorrelatedRequest;
    const res = createFakeResponse(401);

    // Act
    middleware(req, res, (() => undefined) as NextFunction);
    res.emit('finish');

    // Assert
    const allLogs = [...calls.log, ...calls.warn, ...calls.error].join('\n');
    expect(allLogs).not.toContain(secretPassword);
    expect(allLogs).not.toContain(secretToken);
    expect(allLogs).not.toContain('user@example.com');
  });
});
