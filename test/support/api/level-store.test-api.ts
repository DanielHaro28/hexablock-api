import { expect } from '@jest/globals';
import type { AppConfig } from '../../../src/common/config/app-config.js';
import type {
  CatalogEntry,
  LevelDetails,
} from '../../../src/modules/levels/application/level-catalog.js';
import type {
  LevelChange,
  LevelChangesQuery,
  ValidatedLevel,
} from '../../../src/modules/levels/application/level-repository.js';
import { PrismaLevelCatalog } from '../../../src/modules/levels/infrastructure/prisma-level-catalog.js';
import { PrismaLevelRepository } from '../../../src/modules/levels/infrastructure/prisma-level-repository.js';
import type { Level, Prisma } from '../../../src/prisma/generated/client.js';
import { PrismaService } from '../../../src/prisma/prisma.service.js';
import { LevelCursor } from '../../../src/modules/levels/domain/level-cursor.js';
import type { LevelJson } from '../mothers/level.mother.js';
import { IntegrationDatabase, storeLevel } from './integration-database.js';

/** A download of levels: from the start of the order unless it names the level whose position it continues from. */
export type LevelDownload = Pick<LevelChangesQuery, 'gameId' | 'topologies'> & {
  /** The id of a level given before: the download continues after the position it had when it was stored. */
  readonly after?: string;
  readonly limit?: number;
};

/**
 * The levels stored in PostgreSQL, through `PrismaLevelRepository` and `PrismaLevelCatalog`, as a test sees it
 * (LVL-01, LVL-02, RN-COM-108, D-231, ESTRATEGIA-PRUEBAS §5.1).
 *
 * `start()` empties the database; `given…` stores levels before the action and returns this API so the calls
 * chain; a single `when…` lists the download, creates, updates or looks up levels, or asks the catalog; `then…`
 * checks the answer, the error and the rows. It hides the connection and the construction of the adapters.
 */
export class LevelStoreTestApi {
  private readonly repository: PrismaLevelRepository;
  private readonly catalog: PrismaLevelCatalog;
  private readonly arrangements: (() => Promise<void>)[] = [];
  /** The position each given level had when it was stored. */
  private readonly storedSeqs = new Map<string, bigint>();
  private downloads: LevelChange[][] = [];
  private versions: (number | undefined)[] = [];
  private entries: ReadonlyMap<string, CatalogEntry> = new Map();
  private details: readonly LevelDetails[] = [];
  private results: PromiseSettledResult<void>[] = [];
  private rowBefore: Level | null = null;
  private error: unknown;

  private constructor(private readonly prisma: PrismaService) {
    this.repository = new PrismaLevelRepository(prisma);
    this.catalog = new PrismaLevelCatalog(prisma);
  }

  /** A new API over an empty database. */
  static async start(): Promise<LevelStoreTestApi> {
    return new LevelStoreTestApi(await IntegrationDatabase.empty());
  }

  static close(): Promise<void> {
    return IntegrationDatabase.close();
  }

  /** A level stored the way the publisher does, in this order. */
  givenThePublishedLevel(level: LevelJson): this {
    this.arrangements.push(async () => {
      const row = await storeLevel(this.prisma, level);
      this.storedSeqs.set(row.id, row.changeSeq);
    });
    return this;
  }

  /** The stored level changed to `version`, in its column and in its document, as a publication of LVL-02 does. */
  givenTheLevelChangedToVersion(level: LevelJson, version: number): this {
    this.arrangements.push(async () => {
      await this.prisma.level.update({
        where: { id: level['id'] as string },
        data: { version, data: { ...level, version } },
      });
    });
    return this;
  }

  /** A level created through the repository before the action. */
  givenTheCreatedLevel(level: ValidatedLevel): this {
    this.arrangements.push(() => this.repository.create(level));
    return this;
  }

  /** One or more downloads, asked one after the other. */
  async whenTheChangesAreListed(...downloads: readonly LevelDownload[]): Promise<void> {
    await this.arrange();
    for (const { gameId, topologies, after, limit = 100 } of downloads) {
      const afterSeq = after === undefined ? 0n : (this.storedSeqs.get(after) ?? 0n);
      this.downloads.push(
        await this.repository.listChangedAfter({
          gameId,
          topologies,
          after: { xid: null, seq: afterSeq },
          limit,
        }),
      );
    }
  }

  async whenTheLevelIsCreated(level: ValidatedLevel): Promise<void> {
    await this.arrange();
    await this.run(() => this.repository.create(level));
  }

  async whenTheLevelIsCreatedTwiceAtOnce(level: ValidatedLevel): Promise<void> {
    await this.arrange();
    this.results = await Promise.allSettled([
      this.repository.create(level),
      this.repository.create(level),
    ]);
  }

  /** The level is updated; its row is read first, to compare it with what the update leaves. */
  async whenTheLevelIsUpdated(level: ValidatedLevel): Promise<void> {
    await this.arrange();
    this.rowBefore = await this.prisma.level.findUnique({ where: { id: level.id } });
    await this.run(() => this.repository.update(level));
  }

  async whenTheLevelIsUpdatedTwiceAtOnce(level: ValidatedLevel): Promise<void> {
    await this.arrange();
    this.results = await Promise.allSettled([
      this.repository.update(level),
      this.repository.update(level),
    ]);
  }

  /**
   * Opens transaction A and inserts `levelA`, opens transaction B and inserts `levelB`, commits B,
   * reads with `listChangedAfter`, then commits A and reads again from the intermediate position (RN-COM-77).
   */
  async whenConcurrentInsertsCommitInReverseOrderWithIntermediateRead(
    levelA: ValidatedLevel,
    levelB: ValidatedLevel,
  ): Promise<void> {
    await this.arrange();
    const createIn = (tx: Prisma.TransactionClient, level: ValidatedLevel) =>
      tx.level.create({
        data: {
          id: level.id,
          gameId: level.gameId,
          topology: level.topology,
          order: level.order,
          version: level.version,
          data: level.document as Prisma.InputJsonObject,
        },
      });
    await this.runReverseCommitWithIntermediateRead(
      {
        gameId: levelA.gameId,
        topologies: [levelA.topology, levelB.topology],
        after: LevelCursor.START,
      },
      (tx) => createIn(tx, levelA),
      (tx) => createIn(tx, levelB),
    );
  }

  /**
   * Opens transaction A and updates `levelA`, opens transaction B and updates `levelB`, commits B,
   * reads with `listChangedAfter` starting after `levelB`'s initial position, then commits A and reads again
   * from the intermediate position (RN-COM-77).
   */
  async whenConcurrentUpdatesCommitInReverseOrderWithIntermediateRead(
    levelA: ValidatedLevel,
    levelB: ValidatedLevel,
  ): Promise<void> {
    await this.arrange();
    const afterInitial = this.storedSeqs.get(levelB.id) ?? 0n;
    const updateIn = (tx: Prisma.TransactionClient, level: ValidatedLevel) =>
      tx.level.update({
        where: { id: level.id },
        data: {
          gameId: level.gameId,
          topology: level.topology,
          order: level.order,
          version: level.version,
          data: level.document as Prisma.InputJsonObject,
        },
      });
    await this.runReverseCommitWithIntermediateRead(
      {
        gameId: levelA.gameId,
        topologies: [levelA.topology, levelB.topology],
        after: { xid: null, seq: afterInitial },
      },
      (tx) => updateIn(tx, levelA),
      (tx) => updateIn(tx, levelB),
    );
  }

  /** The stored version of each level, in order. */
  async whenTheVersionsAreLookedUp(...ids: readonly string[]): Promise<void> {
    await this.arrange();
    for (const id of ids) this.versions.push(await this.repository.findVersion(id));
  }

  async whenTheCatalogIsAskedFor(...ids: readonly string[]): Promise<void> {
    await this.arrange();
    this.entries = await this.catalog.findByIds(ids);
  }

  /** The catalog is asked for the place and the `variant` section of these levels (D-274). */
  async whenTheDetailsAreAskedFor(...ids: readonly string[]): Promise<void> {
    await this.arrange();
    this.details = await this.catalog.findDetailsByIds(ids);
  }

  /** The first download has only this level, as it was stored. */
  thenTheOnlyListedLevelIs(level: LevelJson): void {
    expect(this.downloads[0]).toHaveLength(1);
    expect(this.downloads[0]?.[0]?.level).toEqual(level);
  }

  thenTheFirstChangeNumberIsABigint(): void {
    expect(typeof this.downloads[0]?.[0]?.changeSeq).toBe('bigint');
  }

  /** The ids of the first download, in its order. */
  thenTheListedIdsAre(...ids: readonly string[]): void {
    expect(this.idsOf(0)).toEqual(ids);
  }

  /** The ids of each download, in its order. */
  thenTheDownloadsHaveTheIds(...ids: readonly (readonly string[])[]): void {
    expect(this.downloads.map((_, index) => this.idsOf(index))).toEqual(ids);
  }

  thenTheNumberOfListedLevelsIs(count: number): void {
    expect(this.downloads[0]).toHaveLength(count);
  }

  /** In the first download, the first level comes before the second. */
  thenTheChangeNumbersIncrease(): void {
    const [first, second] = this.downloads[0] ?? [];
    expect(first!.changeSeq < second!.changeSeq).toBe(true);
  }

  /** The first level listed has a higher change number than the level `id` had when it was stored (RN-COM-77). */
  thenTheFirstListedChangeIsNewerThanWhenStored(id: string): void {
    expect(this.downloads[0]?.[0]?.changeSeq).toBeGreaterThan(this.storedSeqs.get(id)!);
  }

  thenTheFirstListedVersionIs(version: number): void {
    expect(this.downloads[0]?.[0]?.level['version']).toBe(version);
  }

  async thenTheStoredRowOf(id: string, columns: Partial<Level>): Promise<void> {
    expect(await this.rowOf(id)).toMatchObject(columns);
  }

  async thenTheStoredDocumentOf(id: string, level: LevelJson): Promise<void> {
    expect((await this.rowOf(id)).data).toEqual(level);
  }

  async thenTheStoredVersionOf(id: string, version: number): Promise<void> {
    expect((await this.rowOf(id)).version).toBe(version);
  }

  async thenTheVersionInTheStoredDocumentOf(id: string, version: number): Promise<void> {
    expect(((await this.rowOf(id)).data as Record<string, unknown>)['version']).toBe(version);
  }

  /** The update gave the level a higher change number: it moved to the end of the download (D-48). */
  async thenItsChangeNumberGrew(id: string): Promise<void> {
    expect((await this.rowOf(id)).changeSeq).toBeGreaterThan(this.rowBefore!.changeSeq);
  }

  async thenItsPublicationDateDidNotChange(id: string): Promise<void> {
    expect((await this.rowOf(id)).publishedAt).toEqual(this.rowBefore!.publishedAt);
  }

  /** A new download of the whole order has these ids. */
  async thenTheDownloadOf(download: LevelDownload, ...ids: readonly string[]): Promise<void> {
    const changes = await this.repository.listChangedAfter({
      gameId: download.gameId,
      topologies: download.topologies,
      after: LevelCursor.START,
      limit: download.limit ?? 100,
    });
    expect(changes.map((change) => change.level['id'])).toEqual(ids);
  }

  thenTheVersionsFoundAre(...versions: readonly (number | undefined)[]): void {
    expect(this.versions).toEqual(versions);
  }

  thenItIsRejectedWith(type: abstract new (...args: never[]) => Error): void {
    expect(this.error).toBeInstanceOf(type);
  }

  thenTheErrorCodeIs(code: string): void {
    expect(this.error).toMatchObject({ code });
  }

  thenOnlyOneSucceeded(): void {
    expect(this.results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  }

  thenTheOtherIsRejectedWithTheCode(code: string): void {
    expect(this.results.find((result) => result.status === 'rejected')).toMatchObject({
      reason: { code },
    });
  }

  thenTheCatalogEntryOf(id: string, entry: CatalogEntry): void {
    expect(this.entries.get(id)).toEqual(entry);
  }

  /** The catalog answered these ids, in its order. */
  thenTheCatalogFoundOnly(...ids: readonly string[]): void {
    expect([...this.entries.keys()]).toEqual(ids);
  }

  thenTheCatalogFoundNothing(): void {
    expect(this.entries.size).toBe(0);
  }

  /** The details the catalog answered, in any order. */
  thenTheDetailsAre(
    ...details: readonly (Omit<LevelDetails, 'variant'> & { readonly variant: object })[]
  ): void {
    expect([...this.details].sort((a, b) => a.id.localeCompare(b.id))).toEqual(details);
  }

  /** Both concurrent writes were delivered across the intermediate and final downloads without losing A. */
  thenBothLevelsWereDelivered(
    ...expected: readonly { readonly id: string; readonly version: number }[]
  ): void {
    const delivered = this.downloads
      .flat()
      .map((change) => ({ id: change.level['id'], version: change.level['version'] }));
    expect(delivered).toHaveLength(expected.length);
    expect(delivered).toEqual(expect.arrayContaining([...expected]));
  }

  private async runReverseCommitWithIntermediateRead(
    query: Omit<LevelChangesQuery, 'limit'>,
    writeA: (tx: Prisma.TransactionClient) => Promise<unknown>,
    writeB: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ): Promise<void> {
    const config = { databaseUrl: process.env.DATABASE_URL ?? '' } as AppConfig;
    const clientA = new PrismaService(config);
    const clientB = new PrismaService(config);
    await Promise.all([clientA.$connect(), clientB.$connect()]);
    try {
      const aWritten = Promise.withResolvers<void>();
      const allowACommit = Promise.withResolvers<void>();
      let aError: unknown;

      const txA = clientA
        .$transaction(async (tx) => {
          await writeA(tx);
          aWritten.resolve();
          await allowACommit.promise;
        })
        .catch((error: unknown) => {
          aError = error;
          aWritten.resolve();
        });

      await aWritten.promise;
      if (aError !== undefined) throw aError;

      await clientB.$transaction(async (tx) => {
        await writeB(tx);
      });

      const firstPage = await this.repository.listChangedAfter({ ...query, limit: 100 });
      const last = firstPage.at(-1);
      const nextAfter =
        last === undefined ? query.after : { xid: last.changeXid, seq: last.changeSeq };

      allowACommit.resolve();
      await txA;
      if (aError !== undefined) throw aError;

      const secondPage = await this.repository.listChangedAfter({
        ...query,
        after: nextAfter,
        limit: 100,
      });
      this.downloads = [firstPage, secondPage];
    } finally {
      await Promise.all([clientA.$disconnect(), clientB.$disconnect()]);
    }
  }

  private idsOf(download: number): unknown[] {
    return (this.downloads[download] ?? []).map((change) => change.level['id']);
  }

  private rowOf(id: string): Promise<Level> {
    return this.prisma.level.findUniqueOrThrow({ where: { id } });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      this.error = error;
    }
  }

  private async arrange(): Promise<void> {
    for (const arrangement of this.arrangements.splice(0)) await arrangement();
  }
}
