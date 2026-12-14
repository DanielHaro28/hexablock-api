import { ConflictError, NotFoundError } from '../../src/common/domain/domain-error.js';
import type {
  ILevelRepository,
  LevelChange,
  LevelChangesQuery,
  LevelDocument,
  ValidatedLevel,
} from '../../src/modules/levels/application/level-repository.js';
import type {
  LevelGameId,
  LevelTopology,
} from '../../src/modules/levels/domain/level-topologies.js';

/** A change of the download with the variant and the topology the query filters by. */
export type StoredLevelChange = Omit<LevelChange, 'changeXid'> & {
  readonly changeXid?: bigint;
  readonly gameId: string;
  readonly topology: string;
};

/**
 * Hand-written fake of `ILevelRepository` (D-56): it keeps the changes of the download in memory, records the
 * queries, and keeps what the administrator publishes in `published`.
 */
export class InMemoryLevelRepository implements ILevelRepository {
  readonly queries: LevelChangesQuery[] = [];
  readonly published = new Map<string, ValidatedLevel>();
  /** How many times a stored version was read with `findVersion`. */
  versionReads = 0;

  private readonly changes: StoredLevelChange[] = [];

  constructor(changes: readonly StoredLevelChange[] = []) {
    this.addChanges(...changes);
  }

  /** Adds changes to the download, in any order. */
  addChanges(...changes: readonly StoredLevelChange[]): void {
    this.changes.push(...changes);
  }

  /** Keeps a level as published, with the columns `LevelValidator` reads from it. */
  store(document: LevelDocument): void {
    this.published.set(document['id'] as string, {
      id: document['id'] as string,
      gameId: document['gameId'] as LevelGameId,
      topology: document['topology'] as LevelTopology,
      order: document['order'] as number,
      version: document['version'] as number,
      document,
    });
  }

  listChangedAfter(query: LevelChangesQuery): Promise<LevelChange[]> {
    this.queries.push(query);
    return Promise.resolve(
      this.changes
        .map((change) => ({ ...change, changeXid: change.changeXid ?? 0n }))
        .filter((change) => {
          if (change.gameId !== query.gameId) return false;
          if (!(query.topologies as readonly string[]).includes(change.topology)) return false;
          if (query.after.xid === null) return change.changeSeq > query.after.seq;
          return (
            change.changeXid > query.after.xid ||
            (change.changeXid === query.after.xid && change.changeSeq > query.after.seq)
          );
        })
        .sort((a, b) => {
          if (a.changeXid !== b.changeXid) return a.changeXid < b.changeXid ? -1 : 1;
          return a.changeSeq < b.changeSeq ? -1 : 1;
        })
        .slice(0, query.limit)
        .map(({ changeXid, changeSeq, level }) => ({ changeXid, changeSeq, level })),
    );
  }

  findVersion(id: string): Promise<number | undefined> {
    this.versionReads += 1;
    return Promise.resolve(this.published.get(id)?.version);
  }

  create(level: ValidatedLevel): Promise<void> {
    if (this.published.has(level.id)) return Promise.reject(new ConflictError('level-exists'));
    this.published.set(level.id, level);
    return Promise.resolve();
  }

  /**
   * Replaces the level only when its version is higher, and otherwise answers what the port promises: the real
   * adapter checks the version in the same statement that writes (`version < new`), so the use case relies on it
   * instead of reading the version first (api #93). The concurrency is tested with PostgreSQL.
   */
  update(level: ValidatedLevel): Promise<void> {
    const stored = this.published.get(level.id);
    if (stored === undefined) return Promise.reject(new NotFoundError());
    if (stored.version >= level.version) return Promise.reject(new ConflictError('stale-version'));
    this.published.set(level.id, level);
    return Promise.resolve();
  }
}
