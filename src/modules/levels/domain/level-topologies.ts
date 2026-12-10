import type { ILevelVariantStrategy } from './level-variant-strategy.js';

/**
 * The variants that are played by levels (`levelGameId` of the contract). It is the one list of them: the type and
 * the validation of a request come from it, so a new variant with levels is one more entry here (D-261).
 */
export const LEVEL_GAME_IDS = ['hexa-fit', 'hexa-sort'] as const;

/** One of `LEVEL_GAME_IDS`. */
export type LevelGameId = (typeof LEVEL_GAME_IDS)[number];

/** The cell shapes a player can choose (RN-TOP-30). */
export type Topology = 'hex' | 'square' | 'tri' | 'cube';

/** Every `Topology`, for the validation of a request (`topology` of `common.schema.json`). */
export const TOPOLOGIES = ['hex', 'square', 'tri', 'cube'] as const satisfies readonly Topology[];

/** What a level declares: a topology, or `any` for a Hexa Sort level without initial stacks (RN-COM-75). */
export type LevelTopology = Topology | 'any';

/**
 * The topologies that are delivered when the app asks for `topology`. A level of a variant whose strategy accepts
 * `any` (Hexa Sort) and that declares it is played with the shape the player chose, so it comes with every
 * topology; Hexa Fit has no `any` (RN-COM-75, D-260).
 */
export function topologiesToDeliver(
  variant: Pick<ILevelVariantStrategy, 'acceptsAnyTopology'>,
  topology: Topology,
): readonly LevelTopology[] {
  return variant.acceptsAnyTopology ? [topology, 'any'] : [topology];
}
