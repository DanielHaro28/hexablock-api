import { expect } from '@jest/globals';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Public, PublicWithOptionalUser } from '../../../src/common/presentation/public.js';
import type { AuthenticatedUser } from '../../../src/modules/auth/application/token-verifier.js';
import type { AuthenticatedRequest } from '../../../src/modules/auth/presentation/current-user.decorator.js';
import { JwtAuthGuard } from '../../../src/modules/auth/presentation/jwt-auth.guard.js';
import { StubTokenVerifier } from '../fake-auth-ports.js';

/** Two routes: the ranking, which reads the caller if it can, and one that is only public. */
class Routes {
  @PublicWithOptionalUser()
  ranking(): void {}

  @Public()
  health(): void {}
}

/**
 * `JwtAuthGuard` on the public routes, as a test sees it (SEC-API-02, RN-COM-106, D-231).
 *
 * `given…` chooses the `Authorization` header and what the token verifier answers, and returns this API so the
 * calls chain; a single `when…` sends the request to a route; `then…` checks whether it passed, who the request
 * says the caller is, and whether the token was read at all.
 */
export class AuthGuardTestApi {
  private readonly verifier = new StubTokenVerifier();
  private readonly guard = new JwtAuthGuard(new Reflector(), this.verifier);
  private readonly request = { headers: {} } as AuthenticatedRequest;
  private allowed: boolean | undefined;
  private error: unknown;

  givenTheHeader(authorization: string): this {
    this.request.headers.authorization = authorization;
    return this;
  }

  givenTheTokenBelongsTo(user: AuthenticatedUser): this {
    this.verifier.answering(user);
    return this;
  }

  givenTheVerifierFailsWith(error: Error): this {
    this.verifier.failingWith(error);
    return this;
  }

  /** A public route that reads the caller if it can, as the ranking. */
  async whenTheRankingIsRequested(): Promise<void> {
    await this.send('ranking');
  }

  /** A route that is only public, as the health check. */
  async whenTheHealthIsRequested(): Promise<void> {
    await this.send('health');
  }

  thenTheRequestPasses(): void {
    expect(this.error).toBeUndefined();
    expect(this.allowed).toBe(true);
  }

  thenTheCallerIs(user: AuthenticatedUser): void {
    expect(this.request.user).toEqual(user);
  }

  thenTheCallerIsAnonymous(): void {
    expect(this.request.user).toBeUndefined();
  }

  thenTheTokenWasNotRead(): void {
    expect(this.verifier.calls).toBe(0);
  }

  thenTheRequestFailsWith(error: Error): void {
    expect(this.error).toBe(error);
  }

  private async send(handler: keyof Routes): Promise<void> {
    const context = {
      getHandler: () => Routes.prototype[handler],
      getClass: () => Routes,
      switchToHttp: () => ({ getRequest: () => this.request }),
    } as unknown as ExecutionContext;
    try {
      this.allowed = await this.guard.canActivate(context);
    } catch (error) {
      this.error = error;
    }
  }
}
