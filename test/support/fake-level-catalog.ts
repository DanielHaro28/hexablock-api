import type {
  CatalogEntry,
  ILevelCatalog,
  LevelDetails,
} from '../../src/modules/levels/application/level-catalog.js';

/** What the fake keeps of a published level. */
interface PublishedLevel extends CatalogEntry {
  readonly order: number;
  readonly variant: Readonly<Record<string, unknown>>;
}

/** Hand-written fake of `ILevelCatalog` (D-56): the published levels, by id, in memory. */
export class InMemoryLevelCatalog implements ILevelCatalog {
  readonly asked: string[][] = [];
  /** The ids each call of `findDetailsByIds` asked for, in order. */
  readonly askedForDetails: string[][] = [];
  private readonly entries: Record<string, PublishedLevel> = {};

  constructor(entries: Readonly<Record<string, CatalogEntry>> = {}) {
    for (const [id, entry] of Object.entries(entries)) {
      this.entries[id] = { ...entry, order: 1, variant: {} };
    }
  }

  /** Publishes one more level for a variant and a topology, in place `order` and with its `variant` section. */
  publish(
    levelId: string,
    gameId: CatalogEntry['gameId'],
    topology: CatalogEntry['topology'],
    { order = 1, variant = {} }: { order?: number; variant?: Record<string, unknown> } = {},
  ): this {
    this.entries[levelId] = { gameId, topology, order, variant };
    return this;
  }

  findByIds(ids: readonly string[]): Promise<ReadonlyMap<string, CatalogEntry>> {
    this.asked.push([...ids]);
    const found = new Map<string, CatalogEntry>();
    for (const id of ids) {
      const entry = this.entries[id];
      if (entry !== undefined) found.set(id, { gameId: entry.gameId, topology: entry.topology });
    }
    return Promise.resolve(found);
  }

  findDetailsByIds(ids: readonly string[]): Promise<readonly LevelDetails[]> {
    this.askedForDetails.push([...ids]);
    const found: LevelDetails[] = [];
    for (const id of ids) {
      const entry = this.entries[id];
      if (entry !== undefined) {
        found.push({ id, gameId: entry.gameId, order: entry.order, variant: entry.variant });
      }
    }
    return Promise.resolve(found);
  }
}
