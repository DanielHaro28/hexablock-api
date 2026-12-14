import { ForbiddenError, UnauthorizedError } from '../../../common/domain/domain-error.js';
import type { AuthenticatedUser, Role } from './token-verifier.js';

/** Shared role and credential rules for required and optional sessions. */
export const AccessPolicy = {
  requireRole(user: AuthenticatedUser | undefined, required: readonly Role[]): void {
    if (user === undefined || !required.includes(user.role)) throw new ForbiddenError();
  },

  isUnauthorized(error: unknown): boolean {
    return error instanceof UnauthorizedError;
  },
};
