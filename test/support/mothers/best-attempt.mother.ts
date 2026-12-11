import type { RankingScope } from '../../../src/modules/leaderboard/application/best-attempt-reader.js';
import type {
  BestAttemptRecord,
  ResultColumns,
} from '../../../src/modules/progress/application/transaction-runner.js';
import { FIFTH_GAME_ID } from '../fifth-variant-ranking.js';
import type { StoredResult } from '../in-memory-best-attempt-reader.js';

/** The same date for everyone, unless a test is about the tie on the date (RN-COM-105). */
const SAME_TIME = '2026-11-20T10:00:00.000Z';

/** Who got a result: the public name and, unless a test names it, an id made from it. */
interface Player {
  readonly name?: string;
  readonly userId?: string;
  readonly achievedAt?: string;
}

/**
 * The best attempt of a player in one ranking, with the public name the ranking shows (D-231,
 * ESTRATEGIA-PRUEBAS §5.1). Every value is valid by default, so a test names only the datum it cares about.
 */
export class BestAttemptMother {
  /** The ranking of the Hexa Fit level of E-COM-3. */
  static readonly fitHex003: RankingScope = {
    gameId: 'hexa-fit',
    topology: 'hex',
    levelId: 'fit-hex-003',
  };

  /** The ranking of the records of Hexa Lines on the hexagon board. */
  static readonly linesHex: RankingScope = { gameId: 'hexa-lines', topology: 'hex', levelId: null };

  /** The ranking of the records of Hexa Lines on the square board. */
  static readonly linesSquare: RankingScope = {
    gameId: 'hexa-lines',
    topology: 'square',
    levelId: null,
  };

  /** The ranking of the records of Hexa Merge on the hexagon board. */
  static readonly mergeHex: RankingScope = { gameId: 'hexa-merge', topology: 'hex', levelId: null };

  /** The ranking of the Hexa Fit level `fit-hex-004`. */
  static readonly fitHex004: RankingScope = {
    gameId: 'hexa-fit',
    topology: 'hex',
    levelId: 'fit-hex-004',
  };

  /** The ranking of the Hexa Sort level of E-COM-3 (`sort-any-002`, topology `any`) played on the hexagon board. */
  static readonly sortAny002OnHex: RankingScope = {
    gameId: 'hexa-sort',
    topology: 'hex',
    levelId: 'sort-any-002',
  };

  /** The ranking of the level `fifth-any-001` of the synthetic fifth variant (topology `any`) on the hexagon board. */
  static readonly fifthAny001OnHex: RankingScope = {
    gameId: FIFTH_GAME_ID,
    topology: 'hex',
    levelId: 'fifth-any-001',
  };

  /** A Hexa Fit level completed with its stars, time and moves (RN-COM-102). */
  static fitLevel({
    stars = 3,
    timeMs = 50000,
    moves = 4,
    scope = BestAttemptMother.fitHex003,
    ...player
  }: Player & {
    stars?: number;
    timeMs?: number;
    moves?: number;
    scope?: RankingScope;
  } = {}): StoredResult {
    return BestAttemptMother.of(player, scope, { stars, timeMs, moves });
  }

  /** A Hexa Sort level completed with its moves and score (RN-COM-103). */
  static sortLevel({
    moves = 12,
    score = 240,
    scope = { gameId: 'hexa-sort', topology: 'hex', levelId: 'sort-hex-001' },
    ...player
  }: Player & { moves?: number; score?: number; scope?: RankingScope } = {}): StoredResult {
    return BestAttemptMother.of(player, scope, { moves, score });
  }

  /** The record of a variant without levels (RN-COM-101). */
  static record({
    score = 860,
    scope = BestAttemptMother.linesHex,
    ...player
  }: Player & { score?: number; scope?: RankingScope } = {}): StoredResult {
    return BestAttemptMother.of(player, scope, { score });
  }

  /** The levels a player completed in a variant with levels, and their stars (RN-COM-104). */
  static levelsGlobal({
    completedLevels = 5,
    totalStars = 11,
    scope = { gameId: 'hexa-fit', topology: 'hex', levelId: null },
    ...player
  }: Player & {
    completedLevels?: number;
    totalStars?: number;
    scope?: RankingScope;
  } = {}): StoredResult {
    return BestAttemptMother.of(player, scope, { completedLevels, totalStars });
  }

  /** A result with every value set, so it fits the ranking of any kind (ARQ-04-API §4). */
  static withEveryValue({
    stars = 3,
    timeMs = 50000,
    moves = 4,
    score = 240,
    scope = BestAttemptMother.fitHex003,
    ...player
  }: Player & {
    stars?: number;
    timeMs?: number;
    moves?: number;
    score?: number;
    scope?: RankingScope;
  } = {}): StoredResult {
    return BestAttemptMother.of(player, scope, { stars, timeMs, moves, score });
  }

  /**
   * A best attempt as a sync saves it: by default the Hexa Fit level `fit-hex-001`, with 3 stars. Unless the test
   * names `ranked`, it was reached without powers, so its result without powers is the same (RN-COM-116).
   */
  static saved(changes: Partial<BestAttemptRecord> = {}): BestAttemptRecord {
    const { ranked, ...values } = changes;
    const result: Omit<BestAttemptRecord, 'ranked'> = {
      gameId: 'hexa-fit',
      topology: 'hex',
      levelId: 'fit-hex-001',
      stars: 3,
      timeMs: 1000,
      moves: 3,
      achievedAt: '2026-11-10T14:00:00Z',
      ...values,
    };
    return { ...result, ranked: ranked === undefined ? columnsOf(result) : ranked };
  }

  /**
   * The record of Hexa Lines as a sync saves it: the variant has no levels, so the level id is empty. Unless the
   * test names `ranked`, the record was reached without powers, so it is also the record without powers.
   */
  static savedRecord({
    score = 1240,
    achievedAt = '2026-11-12T18:30:00Z',
    ranked,
  }: {
    score?: number;
    achievedAt?: string;
    ranked?: ResultColumns | null;
  } = {}): BestAttemptRecord {
    return {
      gameId: 'hexa-lines',
      topology: 'hex',
      levelId: '',
      score,
      achievedAt,
      ranked: ranked === undefined ? { score, achievedAt } : ranked,
    };
  }

  private static of(
    { name = 'Ana', userId = name.toLowerCase(), achievedAt = SAME_TIME }: Player,
    scope: RankingScope,
    values: Partial<StoredResult>,
  ): StoredResult {
    return { scope, userId, displayName: name, achievedAt, ...values };
  }
}

/** The values of a result, without the variant, topology and level it belongs to. */
function columnsOf(result: Omit<BestAttemptRecord, 'ranked'>): ResultColumns {
  const { stars, timeMs, moves, score, achievedAt } = result;
  return Object.fromEntries(
    Object.entries({ stars, timeMs, moves, score, achievedAt }).filter(
      ([, value]) => value !== undefined,
    ),
  ) as unknown as ResultColumns;
}
