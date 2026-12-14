import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RequestProblems } from '../../../common/application/request-problems.js';
import { AccessPolicy } from '../application/access-policy.js';
import { IS_PUBLIC_KEY, READS_OPTIONAL_USER_KEY } from '../../../common/presentation/public.js';
import type { ITokenVerifier } from '../application/token-verifier.js';
import { TOKEN_VERIFIER } from '../auth.tokens.js';
import type { AuthenticatedRequest } from './current-user.decorator.js';

/** `Authorization: Bearer <token>`; the scheme is not case sensitive (RFC 9110 §11.1). */
const BEARER = /^Bearer[ \t]+(\S+)$/i;

/**
 * Authentication with denial by default (SEC-API-02, ARQ-03-API §4): every route needs a valid token unless it
 * is marked `@Public()`. The token is read only from the `Authorization` header, never from the URL, where it
 * would end up in logs. A request without the header is a plain 401; one with a header that is not a usable
 * token (another scheme, an empty or invalid token) says `invalid_token` (RFC 6750 §3).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(TOKEN_VERIFIER) private readonly verifier: ITokenVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (isPublic === true) {
      if (this.readsOptionalUser(context)) await this.authenticateIfPossible(request);
      return true;
    }

    const header = request.headers.authorization;
    if (header === undefined) throw RequestProblems.unauthorized(false);

    const token = BEARER.exec(header)?.[1];
    if (token === undefined) throw RequestProblems.unauthorized(true);

    request.user = await this.verifier.verify(token);
    return true;
  }

  private readsOptionalUser(context: ExecutionContext): boolean {
    return (
      this.reflector.getAllAndOverride<boolean | undefined>(READS_OPTIONAL_USER_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) === true
    );
  }

  /**
   * On a public route that reads the caller, a valid token sets the user and anything else leaves the request
   * anonymous. Only the verifier's "not valid" is swallowed; any other failure still fails the request.
   */
  private async authenticateIfPossible(request: AuthenticatedRequest): Promise<void> {
    const header = request.headers.authorization;
    const token = header === undefined ? undefined : BEARER.exec(header)?.[1];
    if (token === undefined) return;
    try {
      request.user = await this.verifier.verify(token);
    } catch (error) {
      if (!AccessPolicy.isUnauthorized(error)) throw error;
    }
  }
}
