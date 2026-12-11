import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../prisma/generated/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type {
  ISpendTransactionRunner,
  SpendUnitOfWork,
} from '../application/spend-transaction-runner.js';
import type { SpendEntry } from '../domain/wallet.js';
import { readHistory } from './prisma-spend-history.js';

/**
 * Adapter of `ISpendTransactionRunner`: a PostgreSQL transaction (ARQ-04-API §7). Everything the work keeps is
 * committed together when it ends well, and rolled back when it throws.
 */
@Injectable()
export class PrismaSpendTransactionRunner implements ISpendTransactionRunner {
  constructor(private readonly prisma: PrismaService) {}

  run<T>(work: (unit: SpendUnitOfWork) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => work(unitOfWork(tx)));
  }
}

function unitOfWork(tx: Prisma.TransactionClient): SpendUnitOfWork {
  return {
    async lockUser(userId: string): Promise<void> {
      // The account of a valid token has its row, so `FOR UPDATE` has a row to lock even before the first spend
      // (unlike `progress`, which has to create its row first).
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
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
