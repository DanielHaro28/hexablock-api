/**
 * The economy configuration: how much honey the progress earns, which achievements give a free use and how many
 * powers a game allows (RN-ECO-11, RN-ECO-14, RN-POD-10, D-274). It is a port of the app's layer 2
 * (`hexa_application/lib/src/economy.dart`) and reads an identical copy of the same file (`prisma/seed/economy/`),
 * so both sides compute exactly the same honey (rule 5 of the plan of powers and honey).
 *
 * It names games only by their `gameId`, as the file does. An invalid value throws a `RangeError`: the
 * configuration is part of the build, so it is a broken build, not a player's problem.
 */

/**
 * The honey of each completed level of a game played by levels: `perLevel`, plus `perStar` for each star of its
 * best attempt, plus `perFieldUnit` for each unit of the number `levelField` of the level's definition (RN-ECO-11,
 * D-274). For example `10 + goals` (Hexa Sort) or `10 + 5 × stars` (Hexa Fit).
 */
export interface LevelReward {
  readonly kind: 'levels';
  readonly perLevel: number;
  readonly perStar: number;
  /** The number in the `variant` section of the level's definition that is counted, such as `goals`, or null. */
  readonly levelField: string | null;
  readonly perFieldUnit: number;
}

/** The honey of a record: ⌊ record / `divisor` ⌋, at most `cap` for each cell shape (RN-ECO-11). */
export interface RecordReward {
  readonly kind: 'record';
  readonly divisor: number;
  readonly cap: number;
}

/** What the progress of the games of one `gameId` is worth; its shape matches the shape of the game's progress. */
export type GameReward = LevelReward | RecordReward;

/** Completing the level in place `order` of `gameId` gives one use of the power `item` (RN-ECO-14). */
export interface LevelAchievement {
  readonly kind: 'level';
  readonly gameId: string;
  readonly order: number;
  readonly item: string;
}

/** A record of at least `score` in `gameId` gives one use of the power `item` (RN-ECO-14). */
export interface RecordAchievement {
  readonly kind: 'record';
  readonly gameId: string;
  readonly score: number;
  readonly item: string;
}

/** A goal of the progress that gives one free use of a power once per profile, in any cell shape (RN-ECO-14). */
export type Achievement = LevelAchievement | RecordAchievement;

/** The economy of the suite: the starting gift, the reward of each game, the achievements and the powers per game. */
export interface EconomyConfig {
  /** The honey every profile starts with (RN-ECO-11). */
  readonly startingGift: number;
  /** The reward of each `gameId`; a game that is not here earns nothing. */
  readonly rewards: ReadonlyMap<string, GameReward>;
  /** The achievements that give a free use (RN-ECO-14). */
  readonly achievements: readonly Achievement[];
  /** The most powers a game allows, adding up all its powers (RN-POD-10). */
  readonly powersPerGame: number;
}

/**
 * A level reward. Missing parts are 0.
 * @throws RangeError if a value is negative or not an integer, if `perFieldUnit` is not 0 without a `levelField`,
 * or if `levelField` is empty.
 */
export function levelReward({
  perLevel = 0,
  perStar = 0,
  levelField = null,
  perFieldUnit = 0,
}: Partial<Omit<LevelReward, 'kind'>> = {}): LevelReward {
  checkNotNegative(perLevel, 'perLevel');
  checkNotNegative(perStar, 'perStar');
  checkNotNegative(perFieldUnit, 'perFieldUnit');
  if (levelField === null && perFieldUnit !== 0) {
    throw new RangeError('perFieldUnit needs a levelField to count');
  }
  if (levelField === '') throw new RangeError('levelField must not be empty');
  return { kind: 'levels', perLevel, perStar, levelField, perFieldUnit };
}

/**
 * A record reward of one jar per `divisor` points, at most `cap`.
 * @throws RangeError if `divisor` is not a positive integer or `cap` is negative.
 */
export function recordReward({ divisor, cap }: Omit<RecordReward, 'kind'>): RecordReward {
  checkAtLeastOne(divisor, 'divisor');
  checkNotNegative(cap, 'cap');
  return { kind: 'record', divisor, cap };
}

/**
 * Completing the level in place `order` of `gameId` gives one `item`.
 * @throws RangeError if `gameId` or `item` is empty or `order` is not a positive integer.
 */
export function levelAchievement({
  gameId,
  order,
  item,
}: Omit<LevelAchievement, 'kind'>): LevelAchievement {
  checkNotEmpty(gameId, 'gameId');
  checkNotEmpty(item, 'item');
  checkAtLeastOne(order, 'order');
  return { kind: 'level', gameId, order, item };
}

/**
 * A record of at least `score` in `gameId` gives one `item`.
 * @throws RangeError if `gameId` or `item` is empty or `score` is not a positive integer.
 */
export function recordAchievement({
  gameId,
  score,
  item,
}: Omit<RecordAchievement, 'kind'>): RecordAchievement {
  checkNotEmpty(gameId, 'gameId');
  checkNotEmpty(item, 'item');
  checkAtLeastOne(score, 'score');
  return { kind: 'record', gameId, score, item };
}

/**
 * The economy configuration, with copies of `rewards` and `achievements`.
 * @throws RangeError if `startingGift` is negative or `powersPerGame` is not a positive integer.
 */
export function economyConfig({
  startingGift,
  rewards,
  achievements,
  powersPerGame,
}: {
  readonly startingGift: number;
  readonly rewards: ReadonlyMap<string, GameReward>;
  readonly achievements: readonly Achievement[];
  readonly powersPerGame: number;
}): EconomyConfig {
  checkNotNegative(startingGift, 'startingGift');
  checkAtLeastOne(powersPerGame, 'powersPerGame');
  return {
    startingGift,
    rewards: new Map(rewards),
    achievements: [...achievements],
    powersPerGame,
  };
}

function checkNotNegative(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) throw new RangeError(`${name} must be an integer ≥ 0`);
}

function checkAtLeastOne(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 1) throw new RangeError(`${name} must be an integer ≥ 1`);
}

function checkNotEmpty(value: string, name: string): void {
  if (value === '') throw new RangeError(`${name} must not be empty`);
}
