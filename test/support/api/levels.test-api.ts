import { expect } from '@jest/globals';
import {
  ConflictError,
  InvalidLevelError,
  NotFoundError,
  ValidationError,
} from '../../../src/common/domain/domain-error.js';
import type { LevelDocument } from '../../../src/modules/levels/application/level-repository.js';
import {
  type ListLevelsInput,
  ListLevelsUseCase,
  type LevelsPage,
} from '../../../src/modules/levels/application/list-levels.use-case.js';
import { UpsertLevelUseCase } from '../../../src/modules/levels/application/upsert-level.use-case.js';
import { LevelCursor } from '../../../src/modules/levels/domain/level-cursor.js';
import type { LevelGameId, Topology } from '../../../src/modules/levels/domain/level-topologies.js';
import {
  LevelVariantRegistry,
  levelVariantStrategies,
} from '../../../src/modules/levels/domain/level-variant-registry.js';
import type { ILevelVariantStrategy } from '../../../src/modules/levels/domain/level-variant-strategy.js';
import { Base64LevelCursorCodec } from '../../../src/modules/levels/infrastructure/base64-level-cursor-codec.js';
import { InMemoryLevelRepository, type StoredLevelChange } from '../fake-level-repository.js';
import { FIFTH_LEVEL_GAME_ID, FifthLevelVariantStrategy } from '../fifth-variant-level.js';
import type { LevelJson } from '../mothers/level.mother.js';
import { levelValidator } from './level-validation.test-api.js';

/** What the app asks for; by default the first page of Hexa Fit on the hexagon. */
interface Download {
  readonly gameId?: LevelGameId;
  readonly topology?: Topology;
  readonly limit?: number;
}

/**
 * The published levels, as a test sees them (D-231, ESTRATEGIA-PRUEBAS §5.1): the download of the app (LVL-01,
 * `ListLevelsUseCase`) and what an administrator publishes (LVL-02, `UpsertLevelUseCase`).
 *
 * `given…` chooses the levels already stored and returns this API so the calls chain; a single `when…` runs one
 * download or one publication on an in-memory repository; `then…` checks the pages answered, the error, and the
 * levels that stay stored. The variants are the ones of the suite, unless `givenAFifthVariant` adds one.
 */
export class LevelsTestApi {
  private readonly repository = new InMemoryLevelRepository();
  private readonly cursors = new Base64LevelCursorCodec();
  private readonly extraVariants: Partial<Record<LevelGameId, ILevelVariantStrategy>> = {};
  private readonly pages: LevelsPage[] = [];
  private sentCursor: string | undefined;
  private answer: LevelDocument | undefined;
  private error: unknown;

  /**
   * The synthetic fifth variant is registered with its own level strategy (`FifthLevelVariantStrategy`, api #93,
   * D-261). Nothing else of `levels` changes.
   */
  givenAFifthVariant(): this {
    this.extraVariants[FIFTH_LEVEL_GAME_ID] = new FifthLevelVariantStrategy();
    return this;
  }

  /** Levels in the download order: each at the position of its last change. */
  givenTheLevelChanges(...changes: readonly StoredLevelChange[]): this {
    this.repository.addChanges(...changes);
    return this;
  }

  /** A level an administrator already published. */
  givenThePublishedLevel(level: LevelJson): this {
    this.repository.store(level);
    return this;
  }

  /** The first download, with no cursor. */
  async whenTheAppDownloads(download: Download = {}): Promise<void> {
    await this.download(download);
  }

  /** A later download: the cursor answered for the level at that position. */
  async whenTheAppDownloadsAfter(changeSeq: bigint): Promise<void> {
    await this.download({}, this.cursors.encode({ xid: 0n, seq: changeSeq }));
  }

  async whenTheAppDownloadsWithTheCursor(cursor: string): Promise<void> {
    await this.download({}, cursor);
  }

  /** Page after page, each with the cursor the previous one answered. */
  async whenTheAppDownloadsPages(count: number, limit: number): Promise<void> {
    let cursor: string | undefined;
    for (let page = 0; page < count; page += 1) {
      await this.download({ limit }, cursor);
      cursor = this.pages.at(-1)?.nextCursor;
    }
  }

  /** `POST`: a new level. */
  async whenTheAdministratorPublishes(level: unknown): Promise<void> {
    await this.upsert(level, undefined);
  }

  /** `PUT`: a new version, on the route of the id of the level unless the test names another. */
  async whenTheAdministratorUpdates(
    level: LevelJson,
    routeId = level['id'] as string,
  ): Promise<void> {
    await this.upsert(level, routeId);
  }

  /** The ids of every level answered, page after page. */
  thenTheLevelsAre(...ids: readonly string[]): void {
    expect(this.error).toBeUndefined();
    expect(this.pages.flatMap((page) => page.levels.map((level) => level['id']))).toEqual(ids);
  }

  thenThereAreNoLevels(): void {
    expect(this.lastPage().levels).toEqual([]);
  }

  thenTheLastPageHas(count: number): void {
    expect(this.lastPage().levels).toHaveLength(count);
  }

  /** The cursor answered points to the level at that position. */
  thenTheNextCursorIsAt(changeSeq: bigint): void {
    expect(this.lastPage().nextCursor).toBe(this.cursors.encode({ xid: 0n, seq: changeSeq }));
  }

  thenTheNextCursorIsTheOneItSent(): void {
    expect(this.lastPage().nextCursor).toBe(this.sentCursor);
  }

  thenTheStoreWasAskedFromTheStart(): void {
    expect(this.repository.queries[0]?.after).toEqual(LevelCursor.START);
  }

  thenTheStoreWasAskedForTheTopologies(...topologies: readonly string[]): void {
    expect(this.repository.queries[0]?.topologies).toEqual(topologies);
  }

  thenItAnswersTheLevel(level: LevelJson): void {
    expect(this.error).toBeUndefined();
    expect(this.answer).toEqual(level);
  }

  thenItAnswersTheVersion(version: number): void {
    expect(this.answer?.['version']).toBe(version);
  }

  thenTheStoredVersionIs(version: number, id = 'fit-hex-001'): void {
    expect(this.repository.published.get(id)?.version).toBe(version);
  }

  thenNothingIsStored(): void {
    expect(this.repository.published.size).toBe(0);
  }

  thenItAnswersLevelExists(): void {
    expect(this.error).toBeInstanceOf(ConflictError);
    expect(this.error).toMatchObject({ code: 'level-exists' });
  }

  thenItAnswersStaleVersion(): void {
    expect(this.error).toMatchObject({ code: 'stale-version' });
  }

  /** The use case left the version check to the store, which does it in the same statement that writes. */
  thenTheStoredVersionWasNotReadBeforeTheUpdate(): void {
    expect(this.repository.versionReads).toBe(0);
  }

  thenItAnswersNotFound(): void {
    expect(this.error).toBeInstanceOf(NotFoundError);
  }

  /** A 400 for the level itself (RN-COM-71). */
  thenItRejectsTheLevel(): void {
    expect(this.error).toBeInstanceOf(InvalidLevelError);
  }

  /** A 400 for a field of the request that is not the level. */
  thenItRejectsTheField(pointer: string, code: string): void {
    expect(this.error).toBeInstanceOf(ValidationError);
    expect(this.error).toMatchObject({ errors: [{ pointer, code }] });
  }

  private lastPage(): LevelsPage {
    expect(this.error).toBeUndefined();
    const page = this.pages.at(-1);
    if (page === undefined) throw new Error('No page was downloaded');
    return page;
  }

  private async download(download: Download, cursor?: string): Promise<void> {
    this.sentCursor = cursor;
    const input: ListLevelsInput = {
      gameId: download.gameId ?? 'hexa-fit',
      topology: download.topology ?? 'hex',
      limit: download.limit ?? 100,
      ...(cursor === undefined ? {} : { cursor }),
    };
    const variants = new LevelVariantRegistry({
      ...levelVariantStrategies(),
      ...this.extraVariants,
    });
    try {
      this.pages.push(
        await new ListLevelsUseCase(this.repository, variants, this.cursors).execute(input),
      );
    } catch (error) {
      this.error = error;
    }
  }

  private async upsert(level: unknown, pathId: string | undefined): Promise<void> {
    const upsert = new UpsertLevelUseCase(await levelValidator(), this.repository);
    try {
      this.answer = await upsert.execute({
        level,
        ...(pathId === undefined ? {} : { pathId }),
      });
    } catch (error) {
      this.error = error;
    }
  }
}
