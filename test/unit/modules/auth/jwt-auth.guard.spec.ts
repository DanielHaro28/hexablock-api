import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from '@jest/globals';
import { UnauthorizedError } from '../../../../src/common/domain/domain-error.js';
import { Public, PublicWithOptionalUser } from '../../../../src/common/presentation/public.js';
import type {
  AuthenticatedUser,
  ITokenVerifier,
} from '../../../../src/modules/auth/application/token-verifier.js';
import type { AuthenticatedRequest } from '../../../../src/modules/auth/presentation/current-user.decorator.js';
import { JwtAuthGuard } from '../../../../src/modules/auth/presentation/jwt-auth.guard.js';

const ANA: AuthenticatedUser = { userId: 'user-ana', role: 'USER' };

/** Two routes: the ranking, which reads the caller if it can, and one that is only public. */
class Routes {
  @PublicWithOptionalUser()
  ranking(): void {}

  @Public()
  health(): void {}
}

/** Hand-written stub of the port (D-56): it answers what the test sets, and counts the calls. */
class StubTokenVerifier implements ITokenVerifier {
  calls = 0;
  private answer: () => Promise<AuthenticatedUser> = () => Promise.resolve(ANA);

  answering(user: AuthenticatedUser): this {
    this.answer = () => Promise.resolve(user);
    return this;
  }

  failingWith(error: Error): this {
    this.answer = () => Promise.reject(error);
    return this;
  }

  verify(): Promise<AuthenticatedUser> {
    this.calls += 1;
    return this.answer();
  }
}

function requestWith(authorization?: string): AuthenticatedRequest {
  const headers = authorization === undefined ? {} : { authorization };
  return { headers } as AuthenticatedRequest;
}

function contextFor(handler: keyof Routes, request: AuthenticatedRequest): ExecutionContext {
  return {
    getHandler: () => Routes.prototype[handler],
    getClass: () => Routes,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('SEC-API-02 · JwtAuthGuard on a public route that reads the caller (RN-COM-106)', () => {
  it('should_set_the_user_when_the_token_is_valid', async () => {
    // Arrange
    const guard = new JwtAuthGuard(new Reflector(), new StubTokenVerifier().answering(ANA));
    const request = requestWith('Bearer a-valid-token');

    // Act
    const allowed = await guard.canActivate(contextFor('ranking', request));

    // Assert
    expect(allowed).toBe(true);
    expect(request.user).toEqual(ANA);
  });

  it('should_leave_the_caller_anonymous_when_the_token_is_not_valid', async () => {
    // Arrange
    const guard = new JwtAuthGuard(
      new Reflector(),
      new StubTokenVerifier().failingWith(new UnauthorizedError(true)),
    );
    const request = requestWith('Bearer an-expired-token');

    // Act
    const allowed = await guard.canActivate(contextFor('ranking', request));

    // Assert
    expect(allowed).toBe(true);
    expect(request.user).toBeUndefined();
  });

  it('should_leave_the_caller_anonymous_without_asking_the_verifier_when_no_bearer_token_comes', async () => {
    // Arrange
    const verifier = new StubTokenVerifier().answering(ANA);
    const guard = new JwtAuthGuard(new Reflector(), verifier);
    const request = requestWith('Basic dXNlcjpwYXNz');

    // Act
    const allowed = await guard.canActivate(contextFor('ranking', request));

    // Assert
    expect(allowed).toBe(true);
    expect(request.user).toBeUndefined();
    expect(verifier.calls).toBe(0);
  });

  it('should_fail_the_request_when_the_verifier_fails_for_another_reason', async () => {
    // Arrange
    const failure = new Error('the key store is down');
    const guard = new JwtAuthGuard(new Reflector(), new StubTokenVerifier().failingWith(failure));

    // Act
    const result = guard.canActivate(contextFor('ranking', requestWith('Bearer a-token')));

    // Assert
    await expect(result).rejects.toBe(failure);
  });

  it('should_not_read_the_token_when_the_route_is_only_public', async () => {
    // Arrange
    const verifier = new StubTokenVerifier().answering(ANA);
    const guard = new JwtAuthGuard(new Reflector(), verifier);
    const request = requestWith('Bearer a-valid-token');

    // Act
    const allowed = await guard.canActivate(contextFor('health', request));

    // Assert
    expect(allowed).toBe(true);
    expect(request.user).toBeUndefined();
    expect(verifier.calls).toBe(0);
  });
});
