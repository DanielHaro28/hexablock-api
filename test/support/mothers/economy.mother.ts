import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { EconomyConfig } from '../../../src/modules/wallet/domain/economy.js';
import { mapEconomyConfig } from '../../../src/modules/wallet/infrastructure/economy-json-mapper.js';
import type { Earnings, RewardLevel } from '../../../src/modules/wallet/domain/reward-policy.js';
import type { GameProgress } from '../../../src/modules/progress/domain/progress.js';
import { ProgressMother } from './progress.mother.js';

/** The copy of the app's economy file (RN-ECO-11, 14), identical byte by byte to `app/assets/economy/`. */
const ECONOMY_FILE = resolve(import.meta.dirname, '../../../prisma/seed/economy/economy.json');

/**
 * The economy of the tests (D-231, ESTRATEGIA-PRUEBAS §5.1): the real configuration of `prisma/seed/economy/`, the
 * level definitions the reward reads (D-274) and the profile of the shared example E-ECO-1 (02-RN-ECONOMIA §7).
 * Every call answers a fresh copy.
 */
export class EconomyMother {
  /** The power the fifth level of Hexa Sort gives (RN-ECO-14). */
  static readonly sortHammer = 'sort-hammer';

  /** The power a record of 5 000 in Hexa Lines gives (RN-ECO-14). */
  static readonly linesBomb = 'lines-bomb';

  /** The levels of Hexa Sort and Hexa Fit of E-ECO-1. */
  static readonly s1 = 'sort-hex-001';
  static readonly s2 = 'sort-hex-002';
  static readonly f1 = 'fit-hex-001';
  static readonly f2 = 'fit-hex-002';

  /** The real configuration, read from `prisma/seed/economy/economy.json`. */
  static config(): EconomyConfig {
    return mapEconomyConfig(EconomyMother.json());
  }

  /** The parsed JSON of the real file, with the top-level values `changes` names. */
  static json(changes: Readonly<Record<string, unknown>> = {}): Record<string, unknown> {
    return {
      ...(JSON.parse(readFileSync(ECONOMY_FILE, 'utf8')) as Record<string, unknown>),
      ...changes,
    };
  }

  /** The definition of the Hexa Sort level `id` with `goals` goals, in place `order`. */
  static sortLevel(
    id: string,
    { goals, order = 1 }: { goals: unknown; order?: number },
  ): RewardLevel {
    return {
      gameId: 'hexa-sort',
      id,
      order,
      variant: { goals, palette: ['red', 'green', 'blue'] },
    };
  }

  /** The definition of the Hexa Fit level `id`, in place `order`. */
  static fitLevel(id: string, order = 1): RewardLevel {
    return { gameId: 'hexa-fit', id, order, variant: { pieces: [] } };
  }

  /** The definitions of the levels of E-ECO-1: S1 with 2 goals, S2 with 3, F1 and F2. */
  static eco1Levels(): RewardLevel[] {
    return [
      EconomyMother.sortLevel(EconomyMother.s1, { goals: 2 }),
      EconomyMother.sortLevel(EconomyMother.s2, { goals: 3, order: 2 }),
      EconomyMother.fitLevel(EconomyMother.f1),
      EconomyMother.fitLevel(EconomyMother.f2, 2),
    ];
  }

  /**
   * The profile of E-ECO-1: S1 and S2 completed, F1 with `f1Stars` and F2 with 3 stars, Hexa Lines with records of
   * 12 850 on hexagons and 2 400 on squares, and no Hexa Merge. S1 was completed in `s1Moves` moves.
   */
  static eco1Profile({
    f1Stars = 2,
    s1Moves = 5,
  }: { f1Stars?: number; s1Moves?: number } = {}): GameProgress[] {
    return [
      ProgressMother.sort({ [EconomyMother.s1]: { moves: s1Moves }, [EconomyMother.s2]: {} }),
      ProgressMother.fit({
        [EconomyMother.f1]: { stars: f1Stars },
        [EconomyMother.f2]: { stars: 3 },
      }),
      ProgressMother.joined(
        ProgressMother.record({ gameId: 'hexa-lines', topology: 'hex', score: 12850 }),
        ProgressMother.record({ gameId: 'hexa-lines', topology: 'square', score: 2400 }),
      ),
    ];
  }

  /** A profile of E-ECO-3 that earned 60 jars: the gift of 50 and a Hexa Lines record of 10 000 (and its Bomb). */
  static eco3Profile(): GameProgress[] {
    return [ProgressMother.record({ gameId: 'hexa-lines', topology: 'hex', score: 10000 })];
  }

  /** `earned` jars and the free uses of the achievements, by power. */
  static earnings(earned: number, gifts: Readonly<Record<string, number>> = {}): Earnings {
    return { earned, gifts: new Map(Object.entries(gifts)) };
  }
}
