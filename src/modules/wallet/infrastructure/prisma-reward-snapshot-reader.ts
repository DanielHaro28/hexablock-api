import { Injectable } from '@nestjs/common';
import type { LevelGameId } from '../../levels/domain/level-topologies.js';
import { variantOf } from '../../levels/domain/level-variant-fields.js';
import { Prisma } from '../../../prisma/generated/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type {
  IRewardSnapshotReader,
  WalletRewardSnapshot,
} from '../application/reward-snapshot-reader.js';

/**
 * Adapter of `IRewardSnapshotReader`: reads `user_level_entitlements` and `levels` inside a `REPEATABLE READ`
 * transaction so concurrent catalog updates cannot split a wallet read across two versions.
 */
@Injectable()
export class PrismaRewardSnapshotReader implements IRewardSnapshotReader {
  constructor(private readonly prisma: PrismaService) {}

  async readForUser(
    userId: string,
    levelIds: readonly string[],
    afterEntitlementsRead?: () => Promise<void>,
  ): Promise<WalletRewardSnapshot> {
    return this.prisma.$transaction(
      async (tx) => {
        const entitlementRows = await tx.userLevelEntitlement.findMany({
          where: { userId },
          select: { gameId: true, topology: true, levelId: true, orders: true, variant: true },
        });
        if (afterEntitlementsRead !== undefined) {
          await afterEntitlementsRead();
        }
        const levelRows =
          levelIds.length === 0
            ? []
            : await tx.level.findMany({
                where: { id: { in: [...levelIds] } },
                select: { id: true, gameId: true, order: true, data: true },
              });

        return {
          entitlements: entitlementRows.map((row) => ({
            gameId: row.gameId,
            topology: row.topology,
            levelId: row.levelId,
            orders: row.orders,
            variant: isRecord(row.variant) ? row.variant : {},
          })),
          levels: levelRows.map((row) => ({
            id: row.id,
            gameId: row.gameId as LevelGameId,
            order: row.order,
            variant: variantOf(row.data),
          })),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
