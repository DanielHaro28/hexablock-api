import { Injectable } from '@nestjs/common';
import { RequestProblems } from '../../../common/application/request-problems.js';
import { Prisma } from '../../../prisma/generated/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type { ITransactionRunner, ProgressUnitOfWork } from '../application/transaction-runner.js';
import { progressRepositoryFor } from './prisma-progress-repository.js';

/** Prisma error code for a violated foreign key in a typed query. */
const FOREIGN_KEY_VIOLATION = 'P2003';
/** PostgreSQL error code for a violated foreign key; a raw query reports it inside Prisma's `P2010`. */
const PG_FOREIGN_KEY_VIOLATION = '23503';

/**
 * Adapter of `ITransactionRunner`: a PostgreSQL transaction (ARQ-04-API §3). Everything the work saves is
 * committed together when it ends well, and rolled back when it throws.
 *
 * The only foreign keys a sync writes are the `user_id` of `progress` and `best_attempts`. A violation means that
 * the user of the token no longer exists (it was deleted while the token was still valid), so it is answered like
 * a token that is no longer valid: `401 unauthorized` with `invalid_token`, not a `500` (api #93).
 */
@Injectable()
export class PrismaTransactionRunner implements ITransactionRunner {
  constructor(private readonly prisma: PrismaService) {}

  async run<T>(work: (unit: ProgressUnitOfWork) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction((tx) => work(progressRepositoryFor(tx)));
    } catch (error) {
      if (isForeignKeyViolation(error)) throw RequestProblems.unauthorized(true);
      throw error;
    }
  }
}

/** A violated foreign key, from a typed query (`P2003`) or from a raw one (`P2010` with PostgreSQL's `23503`). */
function isForeignKeyViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === FOREIGN_KEY_VIOLATION) return true;
  const cause = (
    error.meta?.['driverAdapterError'] as { cause?: { originalCode?: unknown } } | undefined
  )?.cause;
  return cause?.originalCode === PG_FOREIGN_KEY_VIOLATION;
}
