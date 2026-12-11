import { expect } from '@jest/globals';
import { type FieldError, InvalidLevelError } from '../../../src/common/domain/domain-error.js';
import type { ValidatedLevel } from '../../../src/modules/levels/application/level-repository.js';
import { LevelValidator } from '../../../src/modules/levels/application/level-validator.js';
import type { LevelGameId } from '../../../src/modules/levels/domain/level-topologies.js';
import {
  LevelVariantRegistry,
  levelVariantStrategies,
} from '../../../src/modules/levels/domain/level-variant-registry.js';
import type { ILevelVariantStrategy } from '../../../src/modules/levels/domain/level-variant-strategy.js';
import { AjvLevelSchemaChecker } from '../../../src/modules/levels/infrastructure/ajv-level-schema-checker.js';
import {
  FIFTH_LEVEL_GAME_ID,
  FifthLevelVariantStrategy,
  SchemaWithTheFifthVariant,
} from '../fifth-variant-level.js';

let checker: Promise<AjvLevelSchemaChecker> | undefined;

/** The schema of the contract, read and compiled once for the whole test file. */
function schemaChecker(): Promise<AjvLevelSchemaChecker> {
  return (checker ??= AjvLevelSchemaChecker.create());
}

/** The validator of LVL-02 as the API builds it: over the schema of the contract (RN-COM-71) and the registry. */
export async function levelValidator(): Promise<LevelValidator> {
  return new LevelValidator(await schemaChecker(), LevelVariantRegistry.ofTheSuite());
}

/**
 * The validator with the synthetic fifth variant registered as a new variant would be (api #93, D-261): one more
 * strategy in the registry, and a schema that knows its `gameId`. `LevelValidator` itself does not change.
 */
async function levelValidatorWithAFifthVariant(): Promise<LevelValidator> {
  const variants: Record<LevelGameId, ILevelVariantStrategy> = {
    ...levelVariantStrategies(),
    [FIFTH_LEVEL_GAME_ID]: new FifthLevelVariantStrategy(),
  };
  return new LevelValidator(
    new SchemaWithTheFifthVariant(await schemaChecker()),
    new LevelVariantRegistry(variants),
  );
}

/**
 * What the backend checks before it publishes a level, as a test sees it (RN-COM-71, D-231): `given…` chooses the
 * body that arrives, a single `when…` checks it against the schema of the contract (`AjvLevelSchemaChecker`) or
 * with the whole `LevelValidator`, and `then…` reads the errors found or the level accepted. The variants are the
 * ones of the suite, unless `givenAFifthVariant` adds one.
 */
export class LevelValidationTestApi {
  private fifthVariant = false;
  private level: unknown;
  private errors: readonly FieldError[] = [];
  private validated: ValidatedLevel | undefined;

  /** The synthetic fifth variant is registered with its own level strategy (`FifthLevelVariantStrategy`). */
  givenAFifthVariant(): this {
    this.fifthVariant = true;
    return this;
  }

  givenTheLevel(level: unknown): this {
    this.level = level;
    return this;
  }

  /** Only `level.schema.json`. */
  async whenTheSchemaChecksIt(): Promise<void> {
    this.errors = (await schemaChecker()).check(this.level);
  }

  /** The schema and then the structural rules of the variant, as LVL-02 and the seed do. */
  async whenItIsValidated(): Promise<void> {
    const validator = this.fifthVariant
      ? await levelValidatorWithAFifthVariant()
      : await levelValidator();
    try {
      this.validated = validator.validate(this.level);
    } catch (error) {
      if (!(error instanceof InvalidLevelError)) throw error;
      this.errors = error.errors;
    }
  }

  thenItIsValid(): void {
    expect(this.errors).toEqual([]);
  }

  /** The columns the database indexes, read from the level. */
  thenItIsAcceptedWithTheColumns(columns: Partial<ValidatedLevel>): void {
    expect(this.validated).toMatchObject(columns);
  }

  thenItKeepsTheWholeLevel(): void {
    expect(this.validated?.document).toEqual(this.level);
  }

  thenItIsRejected(): void {
    expect(this.errors.length).toBeGreaterThan(0);
  }

  thenAnErrorIs(pointer: string, code: string): void {
    expect(this.errors).toContainEqual({ pointer, code });
  }

  thenAnErrorPointsTo(pointer: string): void {
    expect(this.errors.some((error) => error.pointer === pointer)).toBe(true);
  }

  thenAnErrorPointsInside(pointer: string): void {
    expect(this.errors.some((error) => error.pointer.startsWith(pointer))).toBe(true);
  }

  thenNoErrorHasACodeStartingWith(prefix: string): void {
    expect(this.errors.some((error) => error.code.startsWith(prefix))).toBe(false);
  }

  /** Every pointer is a JSON Pointer into the body: the whole body (`''`) or a field of it. */
  thenEveryErrorPointsIntoTheBody(): void {
    expect(
      this.errors.every((error) => error.pointer === '' || error.pointer.startsWith('/')),
    ).toBe(true);
  }

  thenNoErrorShows(text: string): void {
    expect(JSON.stringify(this.errors)).not.toContain(text);
  }

  thenNoErrorIsRepeated(): void {
    const keys = this.errors.map((error) => `${error.pointer}|${error.code}`);
    expect(new Set(keys).size).toBe(keys.length);
  }
}
