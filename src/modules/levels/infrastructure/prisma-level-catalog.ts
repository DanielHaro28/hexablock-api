import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type { CatalogEntry, ILevelCatalog, LevelDetails } from '../application/level-catalog.js';
import type { LevelGameId, LevelTopology } from '../domain/level-topologies.js';

/** Adapter of `ILevelCatalog`: one query for all the ids, whatever their number. */
@Injectable()
export class PrismaLevelCatalog implements ILevelCatalog {
  constructor(private readonly prisma: PrismaService) {}

  async findByIds(ids: readonly string[]): Promise<ReadonlyMap<string, CatalogEntry>> {
    const rows = await this.prisma.level.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, gameId: true, topology: true },
    });
    return new Map(
      rows.map((row) => [
        row.id,
        { gameId: row.gameId as LevelGameId, topology: row.topology as LevelTopology },
      ]),
    );
  }

  /** The `variant` section comes from `data`, the whole level that was validated when it was published (D-19). */
  async findDetailsByIds(ids: readonly string[]): Promise<readonly LevelDetails[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.level.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, gameId: true, order: true, data: true },
    });
    return rows.map((row) => ({
      id: row.id,
      gameId: row.gameId as LevelGameId,
      order: row.order,
      variant: variantOf(row.data),
    }));
  }
}

/** The `variant` section of a stored level, or an empty one if the JSON has none. */
function variantOf(data: unknown): Readonly<Record<string, unknown>> {
  const variant = isObject(data) ? data['variant'] : undefined;
  return isObject(variant) ? variant : {};
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
