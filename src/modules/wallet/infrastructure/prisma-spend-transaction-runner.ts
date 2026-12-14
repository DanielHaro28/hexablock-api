import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type {
  ISpendTransactionRunner,
  SpendUnitOfWork,
} from '../application/spend-transaction-runner.js';
import { spendRepositoryFor } from './prisma-spend-history.js';

/**
 * Adapter of `ISpendTransactionRunner`: a PostgreSQL transaction (ARQ-04-API §7). Everything the work keeps is
 * committed together when it ends well, and rolled back when it throws.
 */
@Injectable()
export class PrismaSpendTransactionRunner implements ISpendTransactionRunner {
  constructor(private readonly prisma: PrismaService) {}

  run<T>(work: (unit: SpendUnitOfWork) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => work(spendRepositoryFor(tx)));
  }
}
