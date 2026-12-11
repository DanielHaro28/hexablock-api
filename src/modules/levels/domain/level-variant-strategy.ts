import type { FieldError } from '../../../common/domain/domain-error.js';
import { type FitVariant, checkFitStructure } from './fit-level-rules.js';
import type { LevelTopology, Topology } from './level-topologies.js';
import { type SortVariant, checkSortStructure } from './sort-level-rules.js';

/**
 * What the levels of one variant do differently from the others (Strategy, OCP; api #93). `LevelValidator` and
 * `topologiesToDeliver` ask the strategy of the `gameId` and never ask which variant it is, so a new variant with
 * levels is one more strategy in `LevelVariantRegistry` and no use case changes (D-261).
 */
export interface ILevelVariantStrategy {
  /**
   * Whether a level of this variant may declare the topology `any` and is then delivered with every topology
   * (RN-COM-75). It is a trait of the variant in each module, so `levels` does not import the strategies of
   * `progress` or `leaderboard` (D-260).
   */
  readonly acceptsAnyTopology: boolean;

  /**
   * The structural rules of a level of the variant that the backend checks (RN-COM-76, D-19), once the schema
   * accepted it. Every problem is a `FieldError` with the JSON Pointer of what is wrong and the id of its rule.
   */
  checkStructure(topology: LevelTopology, variant: unknown): FieldError[];
}

/** Hexa Fit: a figure and its pieces (RN-HF-12). It has no topology `any` (RN-COM-75). */
export class FitLevelVariantStrategy implements ILevelVariantStrategy {
  readonly acceptsAnyTopology = false;

  checkStructure(topology: LevelTopology, variant: unknown): FieldError[] {
    // The schema only accepts a real topology in a Hexa Fit level
    return checkFitStructure(topology as Topology, variant as FitVariant);
  }
}

/**
 * Hexa Sort: the generation and the initial stacks (RN-HS-12). A level without initial stacks may declare the
 * topology `any`, and it is played with the shape the player chose (RN-COM-75).
 */
export class SortLevelVariantStrategy implements ILevelVariantStrategy {
  readonly acceptsAnyTopology = true;

  checkStructure(topology: LevelTopology, variant: unknown): FieldError[] {
    return checkSortStructure(topology, variant as SortVariant);
  }
}
