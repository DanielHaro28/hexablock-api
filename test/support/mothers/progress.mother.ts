import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type {
  FitAttempt,
  GameId,
  GameProgress,
  LevelsSection,
  SortAttempt,
} from '../../../src/modules/progress/domain/progress.js';
import { FIFTH_GAME_ID } from '../fifth-variant-strategy.js';

const EXAMPLES = resolve(import.meta.dirname, '../../../docs/contracts/examples');

/** The date of a result when a test does not care about it: before the clock of every test. */
const ACHIEVED_AT = '2026-11-10T14:12:00Z';

const FIT_ATTEMPT: FitAttempt = { stars: 3, timeMs: 1, moves: 1, achievedAt: ACHIEVED_AT };
const SORT_ATTEMPT: SortAttempt = { moves: 5, score: 100, achievedAt: ACHIEVED_AT };

/**
 * The progress of a user in one variant (D-231, ESTRATEGIA-PRUEBAS §5.1). The shared example E-COM-2 and the
 * other progress examples come from the contract (`docs/contracts/examples`); the rest is built with valid
 * values, so a test names only the datum it cares about. Every call answers a fresh copy, so a test can change it.
 */
export class ProgressMother {
  /** E-COM-2: what the device sends. `levels` changes or adds levels of its `hex` section. */
  static device(levels: Readonly<Record<string, Partial<FitAttempt>>> = {}): GameProgress {
    const device = example<GameProgress>('E-COM-2.device.progress.json');
    const hex = device.sections['hex'] as LevelsSection;
    return {
      ...device,
      sections: {
        ...device.sections,
        hex: { kind: 'levels', levels: { ...hex.levels, ...fitLevels(levels, hex.levels) } },
      },
    };
  }

  /** E-COM-2: what the server has stored. */
  static server(): GameProgress {
    return example<GameProgress>('E-COM-2.server.progress.json');
  }

  /** E-COM-2: the device and the server combined (RN-COM-83, 84). */
  static consolidated(): GameProgress {
    return example<GameProgress>('E-COM-2.consolidated.progress.json');
  }

  /** The Hexa Fit progress with only the level that changed (`sync.progress-update.json`, D-49). */
  static changedLevel(): GameProgress {
    const update = example<{ sections: GameProgress['sections'] }>('sync.progress-update.json');
    return { gameId: 'hexa-fit', sections: update.sections };
  }

  /** The records of Hexa Lines of the contract (`lines.progress.json`). */
  static linesExample(): GameProgress {
    return example<GameProgress>('lines.progress.json');
  }

  /** A progress of `gameId` without any section. */
  static empty(gameId: GameId = 'hexa-fit'): GameProgress {
    return { gameId, sections: {} };
  }

  /** A record of a variant without levels, in one topology. */
  static record({
    gameId = 'hexa-lines',
    topology = 'hex',
    score = 100,
    achievedAt = ACHIEVED_AT,
  }: {
    gameId?: GameId;
    topology?: string;
    score?: number;
    achievedAt?: string;
  } = {}): GameProgress {
    return { gameId, sections: { [topology]: { kind: 'highScore', best: { score, achievedAt } } } };
  }

  /** Hexa Fit levels in one topology: each level is a valid attempt with the values it names. */
  static fit(
    levels: Readonly<Record<string, Partial<FitAttempt>>> = { 'fit-hex-001': {} },
    topology = 'hex',
  ): GameProgress {
    return {
      gameId: 'hexa-fit',
      sections: { [topology]: { kind: 'levels', levels: fitLevels(levels) } },
    };
  }

  /** Hexa Fit progress with these levels in its `hex` section, each a valid attempt; none gives an empty section. */
  static fitWithLevels(...levelIds: readonly string[]): GameProgress {
    return ProgressMother.fit(Object.fromEntries(levelIds.map((levelId) => [levelId, {}])));
  }

  /** Hexa Sort levels in one topology: each level is a valid attempt with the values it names. */
  static sort(
    levels: Readonly<Record<string, Partial<SortAttempt>>> = { 'sort-hex-001': {} },
    topology = 'hex',
  ): GameProgress {
    const attempts: Record<string, SortAttempt> = {};
    for (const [levelId, values] of Object.entries(levels)) {
      attempts[levelId] = { ...SORT_ATTEMPT, ...values };
    }
    return { gameId: 'hexa-sort', sections: { [topology]: { kind: 'levels', levels: attempts } } };
  }

  /**
   * Levels of the synthetic fifth variant in one topology (api #93): each one has the shape of a Sort attempt,
   * with a score under the cap of that variant unless it names another.
   */
  static fifthVariant(
    levels: Readonly<Record<string, Partial<SortAttempt>>> = { 'fifth-any-001': {} },
    topology = 'hex',
  ): GameProgress {
    const underTheCap = Object.fromEntries(
      Object.entries(levels).map(([levelId, values]) => [levelId, { score: 10, ...values }]),
    );
    return { ...ProgressMother.sort(underTheCap, topology), gameId: FIFTH_GAME_ID };
  }

  /** The sections of every part in one progress, with the variant of the first part. */
  static joined(first: GameProgress, ...rest: readonly GameProgress[]): GameProgress {
    const sections = { ...first.sections };
    for (const part of rest) Object.assign(sections, part.sections);
    return { gameId: first.gameId, sections };
  }

  /** `progress` without one level of its `hex` section. */
  static withoutLevel(progress: GameProgress, levelId: string): GameProgress {
    const hex = progress.sections['hex'] as LevelsSection;
    const levels = { ...hex.levels };
    delete levels[levelId];
    return { ...progress, sections: { ...progress.sections, hex: { kind: 'levels', levels } } };
  }
}

/** Each level as a valid Fit attempt: the one in `base`, or the default one, with the values it names. */
function fitLevels(
  levels: Readonly<Record<string, Partial<FitAttempt>>>,
  base: LevelsSection['levels'] = {},
): Record<string, FitAttempt> {
  const attempts: Record<string, FitAttempt> = {};
  for (const [levelId, values] of Object.entries(levels)) {
    attempts[levelId] = { ...FIT_ATTEMPT, ...(base[levelId] as FitAttempt | undefined), ...values };
  }
  return attempts;
}

/** An example of the contract, a fresh copy for each use. */
function example<T>(file: string): T {
  return JSON.parse(readFileSync(resolve(EXAMPLES, file), 'utf8')) as T;
}
