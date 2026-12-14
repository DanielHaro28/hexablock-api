import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type { ILevelEntitlementReader } from '../application/level-entitlement-reader.js';
import type { LevelEntitlement } from '../domain/reward-policy.js';

/** Adapter of `ILevelEntitlementReader`: reads the user's preserved level reward floors from PostgreSQL. */
@Injectable()
export class PrismaLevelEntitlementReader implements ILevelEntitlementReader {
  constructor(private readonly prisma: PrismaService) {}

  async findAllOf(userId: string): Promise<readonly LevelEntitlement[]> {
    const rows = await this.prisma.userLevelEntitlement.findMany({
      where: { userId },
      select: { gameId: true, topology: true, levelId: true, orders: true, variant: true },
    });
    return rows.map((row) => ({
      gameId: row.gameId,
      topology: row.topology,
      levelId: row.levelId,
      orders: row.orders,
      variant: isRecord(row.variant) ? row.variant : {},
    }));
  }
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
