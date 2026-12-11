import type { LevelGameId, LevelTopology } from '../domain/level-topologies.js';

/** What the catalog knows about a published level: where it belongs. */
export interface CatalogEntry {
  readonly gameId: LevelGameId;
  readonly topology: LevelTopology;
}

/**
 * What the honey of a level reads from its definition (D-274): where it belongs, its place in the variant (`order`,
 * for a level achievement) and its `variant` section (for the number a level reward counts, such as `goals`).
 */
export interface LevelDetails {
  readonly id: string;
  readonly gameId: LevelGameId;
  readonly order: number;
  readonly variant: Readonly<Record<string, unknown>>;
}

/**
 * Port of the published levels as other modules see them (ARQ-03-API §3): `progress` asks whether the level of a
 * result exists (RN-COM-108), and `wallet` reads the place and the `variant` section of the levels a player
 * completed to compute the honey (RN-ECO-11, 14, D-274). The adapter lives in the infrastructure of `levels`, which
 * owns the table.
 */
export interface ILevelCatalog {
  /** The published levels among `ids`, by id. An id that is not published is not in the map. */
  findByIds(ids: readonly string[]): Promise<ReadonlyMap<string, CatalogEntry>>;

  /** The details of the published levels among `ids`, in no given order. An id that is not published is left out. */
  findDetailsByIds(ids: readonly string[]): Promise<readonly LevelDetails[]>;
}
