import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../common/domain/domain-error.js';
import { Prisma } from '../../../prisma/generated/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type {
  ILevelRepository,
  LevelChange,
  LevelChangesQuery,
  LevelDocument,
  ValidatedLevel,
} from '../application/level-repository.js';
import {
  hasEconomicRegressionOrOrderChange,
  positiveIntFieldsOf,
  variantOf,
} from '../domain/level-variant-fields.js';

interface LevelChangeRow {
  readonly changeXid: string;
  readonly changeSeq: string;
  readonly data: LevelDocument;
}

interface LockedLevelRow {
  readonly id: string;
  readonly gameId: string;
  readonly order: number;
  readonly version: number;
  readonly data: unknown;
}

/**
 * Adapter of `ILevelRepository`. `change_xid` and `change_seq` are assigned by PostgreSQL on `INSERT` and
 * renewed by a trigger on `UPDATE`. Queries exclude transactions not yet visible to `pg_snapshot_xmin` so a
 * slower concurrent transaction can never be skipped by a cursor (RN-COM-77, D-48).
 */
@Injectable()
export class PrismaLevelRepository implements ILevelRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listChangedAfter(query: LevelChangesQuery): Promise<LevelChange[]> {
    const topologies = [...query.topologies];
    if (topologies.length === 0) return [];

    const cursorFilter =
      query.after.xid === null
        ? Prisma.sql`change_seq > ${query.after.seq}::bigint`
        : Prisma.sql`(change_xid, change_seq) > (${query.after.xid.toString()}::xid8, ${query.after.seq}::bigint)`;

    const rows = await this.prisma.$queryRaw<LevelChangeRow[]>`
      SELECT change_xid::text AS "changeXid", change_seq::text AS "changeSeq", data
      FROM levels
      WHERE game_id = ${query.gameId}
        AND topology = ANY(${topologies}::text[])
        AND change_xid < pg_snapshot_xmin(pg_current_snapshot())
        AND ${cursorFilter}
      ORDER BY change_xid ASC, change_seq ASC
      LIMIT ${query.limit}
    `;

    return rows.map((row) => ({
      changeXid: BigInt(row.changeXid),
      changeSeq: BigInt(row.changeSeq),
      level: row.data,
    }));
  }

  async findVersion(id: string): Promise<number | undefined> {
    const row = await this.prisma.level.findUnique({ where: { id }, select: { version: true } });
    return row?.version;
  }

  async create(level: ValidatedLevel): Promise<void> {
    try {
      await this.prisma.level.create({
        data: { ...columnsOf(level), id: level.id },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_VIOLATION
      ) {
        throw new ConflictError('level-exists');
      }
      throw error;
    }
  }

  async update(level: ValidatedLevel): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const [existing] = await tx.$queryRaw<LockedLevelRow[]>`
        SELECT id, game_id AS "gameId", "order", version, data
        FROM levels
        WHERE id = ${level.id}
        FOR UPDATE
      `;
      if (existing === undefined) throw new NotFoundError();
      if (existing.version >= level.version) throw new ConflictError('stale-version');

      const oldFields = positiveIntFieldsOf(variantOf(existing.data));
      const newFields = positiveIntFieldsOf(variantOf(level.document));
      if (hasEconomicRegressionOrOrderChange(existing.order, oldFields, level.order, newFields)) {
        await snapshotUserEntitlements(tx, existing.gameId, level.id, existing.order, oldFields);
      }

      await tx.level.update({
        where: { id: level.id },
        data: columnsOf(level),
      });
    });
  }
}

/**
 * Snapshots the previous order and positive integer variant fields for every user who already completed `levelId`,
 * keeping the highest field values and accumulating historical orders across multiple updates (RN-COM-74, RN-ECO-12).
 */
async function snapshotUserEntitlements(
  tx: Prisma.TransactionClient,
  gameId: string,
  levelId: string,
  oldOrder: number,
  oldFields: Readonly<Record<string, number>>,
): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO "user_level_entitlements" ("user_id", "game_id", "topology", "level_id", "variant", "orders", "updated_at")
    SELECT
      p."user_id",
      p."game_id",
      sec.key AS "topology",
      ${levelId} AS "level_id",
      ${JSON.stringify(oldFields)}::jsonb AS "variant",
      ARRAY[${oldOrder}]::integer[] AS "orders",
      NOW()
    FROM "progress" p
    CROSS JOIN LATERAL jsonb_each(p."sections") AS sec(key, value)
    WHERE p."game_id" = ${gameId}
      AND sec.value->>'kind' = 'levels'
      AND (sec.value->'levels') ? ${levelId}
    ON CONFLICT ("user_id", "game_id", "topology", "level_id") DO UPDATE SET
      "variant" = (
        SELECT COALESCE(jsonb_object_agg(k, to_jsonb(max_val)), '{}'::jsonb)
        FROM (
          SELECT key AS k, MAX(value::bigint) AS max_val
          FROM (
            SELECT key, value FROM jsonb_each_text("user_level_entitlements"."variant")
            UNION ALL
            SELECT key, value FROM jsonb_each_text(EXCLUDED."variant")
          ) combined
          GROUP BY key
        ) merged
      ),
      "orders" = CASE
        WHEN ${oldOrder} = ANY("user_level_entitlements"."orders")
          THEN "user_level_entitlements"."orders"
        ELSE array_append("user_level_entitlements"."orders", ${oldOrder})
      END,
      "updated_at" = NOW()
  `;
}

/** Prisma error code for a violated unique constraint. */
const UNIQUE_VIOLATION = 'P2002';

/** The columns of a level: the indexed ones, and the whole document in `data`. */
function columnsOf(level: ValidatedLevel) {
  return {
    gameId: level.gameId,
    topology: level.topology,
    order: level.order,
    version: level.version,
    data: level.document as Prisma.InputJsonObject,
  };
}
