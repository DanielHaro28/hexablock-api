import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ValidatedLevel } from '../../../src/modules/levels/application/level-repository.js';
import type { FitVariant } from '../../../src/modules/levels/domain/fit-level-rules.js';
import type { SortVariant } from '../../../src/modules/levels/domain/sort-level-rules.js';
import { FIFTH_LEVEL_GAME_ID } from '../fifth-variant-level.js';

const EXAMPLES = resolve(import.meta.dirname, '../../../docs/contracts/examples');

/** A level as the contract writes it (`level.schema.json`). */
export type LevelJson = Record<string, unknown>;

/** The fields a test changes in a level; `variant` is merged into the variant of the example. */
export type LevelChanges = Readonly<Record<string, unknown>> & { readonly variant?: object };

/** A level in the download order, with the variant and the topology its id names (D-47). */
export interface LevelChangeOf {
  readonly changeSeq: bigint;
  readonly gameId: string;
  readonly topology: string;
  readonly level: LevelJson;
}

/**
 * The levels of the tests (D-231, ESTRATEGIA-PRUEBAS §5.1), built on the examples of the contract
 * (`docs/contracts/examples`): every call answers a fresh copy, so a test can change it, and a test names only
 * the field it cares about.
 */
export class LevelMother {
  /** The Hexa Fit level of the shared example E-HF-NIVEL (`fit-hex-001`, 02-RN-NIVELES §4). */
  static fit(changes: LevelChanges = {}): LevelJson {
    return LevelMother.changed('E-HF-NIVEL.fit-hex-001.level.json', changes);
  }

  /** E-HF-NIVEL with piece B of four cells: the first variation of 02-RN-NIVELES §4, against RN-HF-12 (a). */
  static fitWithPieceBOfFourCells(changes: LevelChanges = {}): LevelJson {
    const variant = LevelMother.fitVariant();
    variant.pieces[1]!.shape.push([1, 1]);
    return LevelMother.fit({ ...changes, variant: { ...variant, ...changes.variant } });
  }

  /** E-HF-NIVEL without one of its fields, against `level.schema.json`. */
  static fitWithout(field: string, changes: LevelChanges = {}): LevelJson {
    const level = LevelMother.fit(changes);
    delete level[field];
    return level;
  }

  /** E-HF-NIVEL with piece A placed partly outside the figure: the second variation, against RN-HF-12 (d). */
  static fitWithPieceAOutsideTheFigure(changes: LevelChanges = {}): LevelJson {
    const variant = LevelMother.fitVariant();
    variant.solution['A'] = [
      [2, -1],
      [2, 0],
      [3, 0],
    ];
    return LevelMother.fit({ ...changes, variant: { ...variant, ...changes.variant } });
  }

  /** E-HF-NIVEL with a three-star move limit below its number of pieces, against RN-HF-12 (g). */
  static fitWithIncoherentThresholds(changes: LevelChanges = {}): LevelJson {
    const variant = LevelMother.fitVariant();
    variant.starThresholds.moves = 1;
    return LevelMother.fit({ ...changes, variant: { ...variant, ...changes.variant } });
  }

  /**
   * E-HF-NIVEL with the three modifiers of RN-HF-14 (D-270): A anchored, B without rotation (its solution keeps
   * the initial orientation, E-HF-7) and a spare piece C of two cells, which has no entry in the solution.
   */
  static fitWithModifiers(changes: LevelChanges = {}): LevelJson {
    const variant = LevelMother.fitVariantWithModifiers();
    return LevelMother.fit({ ...changes, variant: { ...variant, ...changes.variant } });
  }

  /** The Hexa Sort level of topology `any` and no stacks (`sort-any-001`). */
  static sortOfAnyTopology(changes: LevelChanges = {}): LevelJson {
    return LevelMother.changed('sort-any-001.level.json', changes);
  }

  /** The Hexa Sort level with two initial stacks on the hexagon board (`sort-hex-007`). */
  static sortWithStacks(changes: LevelChanges = {}): LevelJson {
    return LevelMother.changed('sort-hex-007.level.json', changes);
  }

  /**
   * The level `fifth-any-001` of the synthetic fifth variant (api #93), of topology `any`, with a goal inside its
   * rule unless the test gives another one.
   */
  static fifthOfAnyTopology(goal = 3): LevelJson {
    return {
      id: 'fifth-any-001',
      gameId: FIFTH_LEVEL_GAME_ID,
      topology: 'any',
      order: 1,
      version: 1,
      variant: { goal },
    };
  }

  /**
   * `sort-hex-007` with the three modifiers of RN-HS-13 (D-270): a wasp with n = 2 on the stack at (2, -2), a honey
   * cell at (0, 0) and a covered comb with n = 1 at (1, 0), both cells without a stack.
   */
  static sortWithModifiers(changes: LevelChanges = {}): LevelJson {
    const variant = LevelMother.sortVariantWithModifiers();
    return LevelMother.sortWithStacks({ ...changes, variant: { ...variant, ...changes.variant } });
  }

  /** The `variant` of E-HF-NIVEL. */
  static fitVariant(): FitVariant {
    return LevelMother.fit()['variant'] as FitVariant;
  }

  /** The `variant` of `sort-any-001`. */
  static sortVariant(): SortVariant {
    return LevelMother.sortOfAnyTopology()['variant'] as SortVariant;
  }

  /** The `variant` of `sort-hex-007`, with initial stacks. */
  static sortVariantWithStacks(): SortVariant {
    return LevelMother.sortWithStacks()['variant'] as SortVariant;
  }

  /** The `variant` of `fitWithModifiers`. */
  static fitVariantWithModifiers(): FitVariant {
    const variant = LevelMother.fitVariant();
    variant.pieces[0]!.anchored = true;
    variant.pieces[1]!.noRotate = true;
    variant.pieces.push({
      id: 'C',
      color: 'pink',
      shape: [
        [0, 0],
        [1, 0],
      ],
      spare: true,
    });
    return variant;
  }

  /** The `variant` of `sortWithModifiers`. */
  static sortVariantWithModifiers(): SortVariant {
    const variant = LevelMother.sortVariantWithStacks();
    variant.wasps = [{ cell: [2, -2], goals: 2 }];
    variant.honeyCells = [[0, 0]];
    variant.covered = [{ cell: [1, 0], goals: 1 }];
    return variant;
  }

  /** An example level of the contract, by the name of its file. */
  static example(file: string): LevelJson {
    return JSON.parse(readFileSync(resolve(EXAMPLES, file), 'utf8')) as LevelJson;
  }

  /** A level of the download at a position of the order; its variant and topology come from its id. */
  static change(changeSeq: bigint, id = 'fit-hex-001'): LevelChangeOf {
    const [variant = '', topology = ''] = id.split('-');
    const gameId = `hexa-${variant}`;
    return { changeSeq, gameId, topology, level: { id, gameId, topology } };
  }

  /** A level as `UpsertLevel` hands it to the repository once it is valid, at `version` (its own by default). */
  static validated(level: LevelJson, version = level['version'] as number): ValidatedLevel {
    return {
      id: level['id'] as string,
      gameId: level['gameId'] as ValidatedLevel['gameId'],
      topology: level['topology'] as ValidatedLevel['topology'],
      order: level['order'] as number,
      version,
      document: { ...level, version },
    };
  }

  private static changed(file: string, { variant, ...fields }: LevelChanges): LevelJson {
    const level = LevelMother.example(file);
    return { ...level, ...fields, variant: { ...(level['variant'] as object), ...variant } };
  }
}
