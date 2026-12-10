import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect } from '@jest/globals';
import type { NewUser } from '../../../src/modules/users/domain/user.js';
import { Prisma, type Level, type User } from '../../../src/prisma/generated/client.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import type { LevelJson } from '../mothers/level.mother.js';
import { IntegrationDatabase, storeLevel } from './integration-database.js';

/** The date of every best attempt of these tests. */
const ACHIEVED_AT = new Date('2026-11-10T14:00:00Z');

/** The migration that adds the results without powers (ECO-04, RN-COM-116). */
const RANKED_RESULTS_MIGRATION = resolve(
  import.meta.dirname,
  '../../../prisma/migrations/20261210224146_ranked_results/migration.sql',
);

/** The statement of that migration that copies what was stored before it, between its two markers. */
function copyOfTheRankedResults(): string {
  const sql = readFileSync(RANKED_RESULTS_MIGRATION, 'utf8');
  const copy = /-- copy-ranked-results:start\r?\n([\s\S]*?)-- copy-ranked-results:end/.exec(
    sql,
  )?.[1];
  if (copy === undefined)
    throw new Error('The migration has no copy of the results without powers');
  return copy;
}

/**
 * The tables, constraints and triggers of the migrations, written straight with the Prisma client, as a test sees
 * them (ARQ-04-API, D-231, ESTRATEGIA-PRUEBAS §5.1).
 *
 * `start()` empties the database; `given…` inserts users, progress, records of Hexa Lines and levels, and returns
 * this API so the calls chain; the records and the progress belong to the first user given. A single `when…`
 * inserts, updates or deletes one row; `then…` checks the row, the error code of PostgreSQL or what is left. It
 * hides the connection.
 */
export class DataModelTestApi {
  private readonly arrangements: (() => Promise<void>)[] = [];
  private readonly users: User[] = [];
  private readonly levels = new Map<string, Level>();
  private user: User | undefined;
  private level: Level | undefined;
  private errorCode: string | undefined;

  private constructor(private readonly prisma: PrismaService) {}

  /** A new API over an empty database. */
  static async start(): Promise<DataModelTestApi> {
    return new DataModelTestApi(await IntegrationDatabase.empty());
  }

  static close(): Promise<void> {
    return IntegrationDatabase.close();
  }

  givenTheUser(user: NewUser): this {
    this.arrangements.push(async () => {
      this.users.push(await this.prisma.user.create({ data: user }));
    });
    return this;
  }

  /** The record of the first user in Hexa Lines on the hexagon board; the level is left out (empty). */
  givenTheRecord(score: number): this {
    this.arrangements.push(async () => {
      await this.insertRecord(score);
    });
    return this;
  }

  /** The first user has a row of progress, with no sections, in this variant. */
  givenTheProgress(gameId: string): this {
    this.arrangements.push(async () => {
      await this.prisma.progress.create({
        data: { userId: this.firstUser().id, gameId, sections: {} },
      });
    });
    return this;
  }

  /**
   * A best attempt of the first user as it was stored before the migration of the results without powers: its
   * `ranked_*` columns are empty. `levelId` empty is a record of Hexa Lines; otherwise a Hexa Fit level.
   */
  givenABestAttemptStoredBeforeTheResultsWithoutPowers(
    levelId: string,
    values: { stars?: number; timeMs?: number; moves?: number; score?: number },
  ): this {
    this.arrangements.push(async () => {
      await this.prisma.bestAttempt.create({
        data: {
          userId: this.firstUser().id,
          gameId: levelId === '' ? 'hexa-lines' : 'hexa-fit',
          topology: 'hex',
          levelId,
          ...values,
          achievedAt: ACHIEVED_AT,
        },
      });
    });
    return this;
  }

  /** A level stored the way the publisher does, in this order. */
  givenTheLevel(level: LevelJson): this {
    this.arrangements.push(async () => {
      const row = await storeLevel(this.prisma, level);
      this.levels.set(row.id, row);
    });
    return this;
  }

  async whenTheUserIsInserted(user: NewUser): Promise<void> {
    await this.arrange();
    await this.run(async () => {
      this.user = await this.prisma.user.create({ data: user });
    });
  }

  /** Another record of the first user, in the same variant, topology and empty level. */
  async whenTheRecordIsInserted(score: number): Promise<void> {
    await this.arrange();
    await this.run(() => this.insertRecord(score));
  }

  async whenTheUserIsDeleted(): Promise<void> {
    await this.arrange();
    await this.prisma.user.delete({ where: { id: this.firstUser().id } });
  }

  async whenTheLevelIsInserted(level: LevelJson): Promise<void> {
    await this.arrange();
    this.level = await storeLevel(this.prisma, level);
  }

  /** The level given before gets a higher version. */
  async whenTheLevelIsUpdated(id: string, version: number): Promise<void> {
    await this.arrange();
    this.level = await this.prisma.level.update({ where: { id }, data: { version } });
  }

  /** Runs the statement of the migration that copies the stored results as results without powers. */
  async whenTheMigrationCopiesTheResultsWithoutPowers(): Promise<void> {
    await this.arrange();
    // The text is the migration file of the repository, never input from a request (SEC-WEB-05)
    await this.prisma.$executeRaw(Prisma.raw(copyOfTheRankedResults()));
  }

  /** Every stored best attempt has the same values, and the same date, as its result without powers. */
  async thenEveryBestAttemptIsAlsoItsResultWithoutPowers(): Promise<void> {
    const rows = await this.prisma.bestAttempt.findMany({ orderBy: { levelId: 'asc' } });
    expect(rows.length).toBeGreaterThan(0);
    expect(
      rows.map((row) => [
        row.rankedStars,
        row.rankedTimeMs,
        row.rankedMoves,
        row.rankedScore,
        row.rankedAchievedAt,
      ]),
    ).toEqual(rows.map((row) => [row.stars, row.timeMs, row.moves, row.score, row.achievedAt]));
  }

  /** PostgreSQL refused the row with a unique constraint (P2002). */
  thenItIsRejectedAsADuplicate(): void {
    expect(this.errorCode).toBe('P2002');
  }

  thenTheInsertedUserHasTheRole(role: User['role']): void {
    expect(this.user?.role).toBe(role);
  }

  async thenNoProgressNorBestAttemptIsLeft(): Promise<void> {
    expect(await this.prisma.progress.count()).toBe(0);
    expect(await this.prisma.bestAttempt.count()).toBe(0);
  }

  /** The level inserted or updated has a higher `change_seq` than the level given before (D-48). */
  thenTheLevelComesAfter(id: string): void {
    expect(this.level?.changeSeq).toBeGreaterThan(this.levels.get(id)!.changeSeq);
  }

  private async insertRecord(score: number): Promise<void> {
    await this.prisma.bestAttempt.create({
      data: {
        userId: this.firstUser().id,
        gameId: 'hexa-lines',
        topology: 'hex',
        score,
        achievedAt: ACHIEVED_AT,
      },
    });
  }

  private firstUser(): User {
    const user = this.users[0];
    if (user === undefined) throw new Error('No user was given');
    return user;
  }

  /** Runs a write and keeps the Prisma error code it fails with. */
  private async run(write: () => Promise<void>): Promise<void> {
    try {
      await write();
    } catch (error) {
      this.errorCode = (error as { code?: string }).code;
    }
  }

  private async arrange(): Promise<void> {
    for (const arrangement of this.arrangements.splice(0)) await arrangement();
  }
}
