import type { DomainIssue, FieldError } from '../../src/common/domain/domain-error.js';
import type { ILevelSchemaChecker } from '../../src/modules/levels/application/level-schema-checker.js';
import type {
  LevelGameId,
  LevelTopology,
} from '../../src/modules/levels/domain/level-topologies.js';
import type { ILevelVariantStrategy } from '../../src/modules/levels/domain/level-variant-strategy.js';
import { FIFTH_GAME_ID } from './fifth-variant-strategy.js';

/**
 * The synthetic fifth variant as a variant with levels (api #93, D-261). `LevelGameId` is a closed union, so a
 * real fifth variant would be one more entry in `LEVEL_GAME_IDS`; the test stands in for that entry with a cast.
 */
export const FIFTH_LEVEL_GAME_ID = FIFTH_GAME_ID as LevelGameId;

/** The highest goal that a level of the fifth variant accepts. */
export const FIFTH_MAX_GOAL = 5;

/** The `variant` of a level of the fifth variant: only a goal. */
export interface FifthVariant {
  goal: number;
}

/**
 * Hand-written level strategy of the fifth variant (D-56). Its structural rule is its own, different from every
 * strategy of the suite, so a test can see which one was used: the goal is a whole number from 1 to
 * `FIFTH_MAX_GOAL`, reported as `fifth-goal`. Like its progress and ranking strategies, a level of topology `any`
 * is delivered with every topology.
 */
export class FifthLevelVariantStrategy implements ILevelVariantStrategy {
  readonly acceptsAnyTopology = true;

  checkStructure(_topology: LevelTopology, variant: unknown): DomainIssue[] {
    const goal = (variant as FifthVariant).goal;
    return Number.isInteger(goal) && goal >= 1 && goal <= FIFTH_MAX_GOAL
      ? []
      : [{ path: ['variant', 'goal'], code: 'fifth-goal' }];
  }
}

/**
 * Hand-written stub of `ILevelSchemaChecker` (D-56). A real fifth variant would also be one more `gameId` and
 * `variant` in `level.schema.json` (the contract); the test stands in for that change: it accepts the levels of the
 * fifth variant and leaves every other level to the schema of the contract.
 */
export class SchemaWithTheFifthVariant implements ILevelSchemaChecker {
  constructor(private readonly contract: ILevelSchemaChecker) {}

  check(level: unknown): FieldError[] {
    const gameId = (level as { gameId?: unknown } | null)?.gameId;
    return gameId === FIFTH_LEVEL_GAME_ID ? [] : this.contract.check(level);
  }
}
