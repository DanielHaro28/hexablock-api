import { UnauthorizedError } from '../../../common/domain/domain-error.js';
import type { SpendUnitOfWork } from '../application/spend-transaction-runner.js';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../prisma/generated/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type { ISpendHistory } from '../application/spend-history.js';
import type { SpendEntry, SpendKind } from '../domain/wallet.js';

/** Adapter of `ISpendHistory`: the rows of `spend_entries` of one user (ARQ-04-API §7). */
@Injectable()
export class PrismaSpendHistory implements ISpendHistory {
  constructor(private readonly prisma: PrismaService) {}

  findAllOf(userId: string): Promise<SpendEntry[]> {
    return readHistory(this.prisma, userId);
  }
}

/**
 * The entries of `userId`, oldest first (by `created_at`, then `id`), with the connection or the transaction
 * `db`. `createdAt` comes back in ISO 8601 UTC with milliseconds, the precision of the column.
 */
export async function readHistory(
  db: Pick<Prisma.TransactionClient, 'spendEntry'>,
  userId: string,
): Promise<SpendEntry[]> {
  const rows = await db.spendEntry.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, kind: true, item: true, jars: true, units: true, createdAt: true },
  });
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind as SpendKind,
    item: row.item,
    jars: row.jars,
    units: row.units,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Repository bound to the active transaction. */
export function spendRepositoryFor(tx: Prisma.TransactionClient): SpendUnitOfWork {
  return {
    async lockUser(userId: string): Promise<void> {
      // If the account was deleted while its token is still valid, reject with invalid_token (401) like progress.
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      if (rows.length === 0) throw new UnauthorizedError(true);
    },

    findAllOf(userId: string): Promise<SpendEntry[]> {
      return readHistory(tx, userId);
    },

    async add(userId: string, entries: readonly SpendEntry[]): Promise<void> {
      await tx.spendEntry.createMany({
        data: entries.map((entry) => ({
          userId,
          id: entry.id,
          kind: entry.kind,
          item: entry.item,
          jars: entry.jars,
          units: entry.units,
          createdAt: new Date(entry.createdAt),
        })),
        // An id the user already has is never changed (RN-ECO-20, 30)
        skipDuplicates: true,
      });
    },
  };
}
