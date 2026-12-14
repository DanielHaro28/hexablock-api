import { Injectable } from '@nestjs/common';
import { UnauthorizedError } from '../../../common/domain/domain-error.js';
import { Prisma } from '../../../prisma/generated/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type {
  BestAttemptRecord,
  ITransactionRunner,
  ProgressUnitOfWork,
} from '../application/transaction-runner.js';
import type { GameId, GameProgress, Section } from '../domain/progress.js';

/** Prisma error code for a violated foreign key in a typed query. */
const FOREIGN_KEY_VIOLATION = 'P2003';
/** PostgreSQL error code for a violated foreign key; a raw query reports it inside Prisma's `P2010`. */
const PG_FOREIGN_KEY_VIOLATION = '23503';

/**
 * Most rows one `INSERT` of best attempts carries. A sync holds at most 1000 levels per topology (the contract),
 * so it is one statement in practice; the cut keeps every statement far below the 65 535 parameters of PostgreSQL.
 */
const BEST_ATTEMPTS_PER_STATEMENT = 1000;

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
      return await this.prisma.$transaction((tx) => work(unitOfWork(tx)));
    } catch (error) {
      if (isForeignKeyViolation(error)) throw new UnauthorizedError(true);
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

function unitOfWork(tx: Prisma.TransactionClient): ProgressUnitOfWork {
  return {
    async lockLevels(levelIds: readonly string[]): Promise<void> {
      const sorted = [...new Set(levelIds)].sort();
      if (sorted.length === 0) return;
      await tx.$queryRaw`
        SELECT id FROM levels
        WHERE id = ANY(${sorted}::text[])
        ORDER BY id ASC
        FOR SHARE`;
    },

    async lockProgress(userId: string, gameId: GameId): Promise<GameProgress | undefined> {
      // `FOR UPDATE` cannot lock a row that does not exist, so two first syncs of a user would both see nothing and
      // the second would fail on the primary key. The row is created empty first (a no-op when it exists); it
      // disappears with the transaction if the sync fails, and an empty row means "no progress yet".
      await tx.$executeRaw`
        INSERT INTO progress (user_id, game_id, sections, updated_at)
        VALUES (${userId}::uuid, ${gameId}, '{}'::jsonb, now())
        ON CONFLICT (user_id, game_id) DO NOTHING`;
      const rows = await tx.$queryRaw<{ sections: Record<string, Section> }[]>`
        SELECT sections FROM progress
        WHERE user_id = ${userId}::uuid AND game_id = ${gameId}
        FOR UPDATE`;

      const sections = rows[0]?.sections ?? {};
      return Object.keys(sections).length === 0 ? undefined : { gameId, sections };
    },

    async saveProgress(userId: string, progress: GameProgress): Promise<void> {
      const sections = progress.sections as unknown as Prisma.InputJsonObject;
      await tx.progress.upsert({
        where: { userId_gameId: { userId, gameId: progress.gameId } },
        create: { userId, gameId: progress.gameId, sections },
        update: { sections },
      });
    },

    async saveBestAttempts(userId: string, attempts: readonly BestAttemptRecord[]): Promise<void> {
      const rows = lastOfEachKey(attempts);
      for (let start = 0; start < rows.length; start += BEST_ATTEMPTS_PER_STATEMENT) {
        await tx.$executeRaw(
          upsertBestAttempts(userId, rows.slice(start, start + BEST_ATTEMPTS_PER_STATEMENT)),
        );
      }
    },
  };
}

/**
 * One `INSERT … ON CONFLICT DO UPDATE` for several best attempts: a new row for each key of the unique index, or
 * the stored row replaced by the one sent, with its result without powers (all `null` when there is none: the
 * ranking reads only these, RN-COM-100, 116). Whether a result is better was decided before
 * (`ProgressConsolidator`), so the row is replaced as it comes. Every value is a parameter (SEC-WEB-05); the id is a random UUID, like the
 * `@default(uuid())` of the Prisma schema.
 */
function upsertBestAttempts(userId: string, attempts: readonly BestAttemptRecord[]): Prisma.Sql {
  const values = attempts.map(
    (attempt) => Prisma.sql`(
      gen_random_uuid(), ${userId}::uuid, ${attempt.gameId}, ${attempt.topology}, ${attempt.levelId},
      ${attempt.stars ?? null}::int, ${attempt.timeMs ?? null}::int, ${attempt.moves ?? null}::int,
      ${attempt.score ?? null}::int, ${new Date(attempt.achievedAt)}::timestamptz,
      ${attempt.ranked?.stars ?? null}::int, ${attempt.ranked?.timeMs ?? null}::int,
      ${attempt.ranked?.moves ?? null}::int, ${attempt.ranked?.score ?? null}::int,
      ${attempt.ranked === null ? null : new Date(attempt.ranked.achievedAt)}::timestamptz
    )`,
  );
  return Prisma.sql`
    INSERT INTO best_attempts
      (id, user_id, game_id, topology, level_id, stars, time_ms, moves, score, achieved_at,
       ranked_stars, ranked_time_ms, ranked_moves, ranked_score, ranked_achieved_at)
    VALUES ${Prisma.join(values)}
    ON CONFLICT (user_id, game_id, topology, level_id) DO UPDATE SET
      stars = EXCLUDED.stars,
      time_ms = EXCLUDED.time_ms,
      moves = EXCLUDED.moves,
      score = EXCLUDED.score,
      achieved_at = EXCLUDED.achieved_at,
      ranked_stars = EXCLUDED.ranked_stars,
      ranked_time_ms = EXCLUDED.ranked_time_ms,
      ranked_moves = EXCLUDED.ranked_moves,
      ranked_score = EXCLUDED.ranked_score,
      ranked_achieved_at = EXCLUDED.ranked_achieved_at`;
}

/**
 * One attempt per key of the unique index, the last one when a key repeats, like the upserts one by one did.
 * PostgreSQL refuses an `ON CONFLICT DO UPDATE` that touches the same row twice in one statement.
 */
function lastOfEachKey(attempts: readonly BestAttemptRecord[]): BestAttemptRecord[] {
  const byKey = new Map<string, BestAttemptRecord>();
  for (const attempt of attempts) {
    byKey.set(JSON.stringify([attempt.gameId, attempt.topology, attempt.levelId]), attempt);
  }
  return [...byKey.values()];
}
