import {
  type FieldError,
  TooManyRequestsError,
  UnauthorizedError,
  ValidationError,
} from '../domain/domain-error.js';

export type { ProblemCode } from '../domain/domain-error.js';
export type FieldProblem = FieldError;

/** Failures shared by request validators and rate limiting adapters. */
export const RequestProblems = {
  unauthorized(invalidToken: boolean): UnauthorizedError {
    return new UnauthorizedError(invalidToken);
  },

  invalidFields(errors: readonly FieldProblem[]): ValidationError {
    return new ValidationError(errors);
  },

  rateLimited(seconds: number): TooManyRequestsError {
    return new TooManyRequestsError(Math.max(1, seconds));
  },
};
