import type { GameProgress, LevelAttempt, Section } from '../../progress/domain/progress.js';
import type { Achievement, EconomyConfig, LevelReward, RecordReward } from './economy.js';

/**
 * What the reward reads from the definition of a level (D-274): where it belongs, its place (`order`, for a level
 * achievement) and its `variant` section (for the number a level reward counts, such as `goals`). The use case reads
 * them from the published levels.
 */
export interface RewardLevel {
  readonly gameId: string;
  readonly id: string;
  readonly order: number;
  readonly variant: Readonly<Record<string, unknown>>;
}

/**
 * Preserved reward entitlement for a level a user already completed before its catalog definition changed
 * (RN-COM-74, RN-ECO-12, RN-ECO-14).
 */
export interface LevelEntitlement {
  readonly gameId: string;
  readonly topology: string;
  readonly levelId: string;
  readonly orders: readonly number[];
  readonly variant: Readonly<Record<string, unknown>>;
}

/** What the progress of a profile earns: the honey and the free uses of the achievements reached, by power. */
export interface Earnings {
  /** The honey earned (RN-ECO-10). */
  readonly earned: number;
  /** How many free uses of each power the achievements give (RN-ECO-14). */
  readonly gifts: ReadonlyMap<string, number>;
}

/** The definitions by `gameId` and level id. */
type Definitions = ReadonlyMap<string, RewardLevel>;

/** The preserved entitlements by `gameId`, `topology` and `levelId`. */
type Entitlements = ReadonlyMap<string, LevelEntitlement>;

/**
 * Adds up the reward table over every game and cell shape of a profile (RN-ECO-10, 11) and finds the achievements it
 * reached (RN-ECO-14). A pure function of the consolidated progress, the level definitions, the configuration
 * (D-262, D-274) and any preserved entitlements, and a port of the app's `RewardPolicy.of`: both are tested with the
 * same examples (E-ECO-1, E-ECO-4, E-ECO-5). It uses the progress of RN-COM-80, with or without powers (RN-ECO-13);
 * since that progress only improves and entitlements preserve prior floors, the honey only goes up (RN-ECO-12).
 *
 * The number `levelField` of a level reward counts only when it is a positive integer; otherwise it adds 0. A
 * completed level whose definition is not in `levels` earns only its level and star parts and does not reach a level
 * achievement unless preserved in `entitlements`.
 *
 * @throws Error if the shape of a game's progress does not match its reward in `config`: the configuration is wrong.
 */
export function rewardOf(
  progress: readonly GameProgress[],
  levels: Iterable<RewardLevel>,
  config: EconomyConfig,
  entitlements: Iterable<LevelEntitlement> = [],
): Earnings {
  const definitions: Definitions = new Map(
    [...levels].map((level) => [key(level.gameId, level.id), level]),
  );
  const preserved: Entitlements = new Map(
    [...entitlements].map((item) => [
      entitlementKey(item.gameId, item.topology, item.levelId),
      item,
    ]),
  );

  let earned = config.startingGift;
  for (const game of progress) {
    const reward = config.rewards.get(game.gameId);
    if (reward === undefined) continue;
    for (const [topology, section] of Object.entries(game.sections)) {
      if (reward.kind === 'levels' && section.kind === 'levels') {
        earned += levelsHoney(
          reward,
          section.levels,
          game.gameId,
          topology,
          definitions,
          preserved,
        );
      } else if (reward.kind === 'record' && section.kind === 'highScore') {
        earned += recordHoney(reward, section.best.score);
      } else {
        throw new Error(
          `The economy gives ${game.gameId} a ${reward.kind} reward, which does not match its ${section.kind} progress in ${topology}`,
        );
      }
    }
  }
  const gifts = new Map<string, number>();
  for (const achievement of config.achievements) {
    if (reached(achievement, progress, definitions, preserved)) {
      gifts.set(achievement.item, (gifts.get(achievement.item) ?? 0) + 1);
    }
  }
  return { earned, gifts };
}

function levelsHoney(
  reward: LevelReward,
  levels: Readonly<Record<string, LevelAttempt>>,
  gameId: string,
  topology: string,
  definitions: Definitions,
  preserved: Entitlements,
): number {
  let honey = 0;
  for (const [levelId, attempt] of Object.entries(levels)) {
    const definition = definitions.get(key(gameId, levelId));
    const entitlement = preserved.get(entitlementKey(gameId, topology, levelId));
    const currentUnits =
      reward.levelField === null ? 0 : positiveInt(definition?.variant[reward.levelField]);
    const preservedUnits =
      reward.levelField === null ? 0 : positiveInt(entitlement?.variant[reward.levelField]);
    const units = Math.max(currentUnits, preservedUnits);
    const stars = 'stars' in attempt ? attempt.stars : 0;
    honey += reward.perLevel + reward.perStar * stars + reward.perFieldUnit * units;
  }
  return honey;
}

function positiveInt(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}

function recordHoney(reward: RecordReward, score: number): number {
  return Math.min(Math.floor(score / reward.divisor), reward.cap);
}

/** Whether some cell shape of the achievement's game reached it: each achievement counts once per profile. */
function reached(
  achievement: Achievement,
  progress: readonly GameProgress[],
  definitions: Definitions,
  preserved: Entitlements,
): boolean {
  return progress
    .filter((game) => game.gameId === achievement.gameId)
    .flatMap((game) => Object.entries(game.sections))
    .some(([topology, section]: [string, Section]) => {
      if (achievement.kind === 'level' && section.kind === 'levels') {
        return Object.keys(section.levels).some((levelId) => {
          const currentOrder = definitions.get(key(achievement.gameId, levelId))?.order;
          if (currentOrder === achievement.order) return true;
          const entitlement = preserved.get(entitlementKey(achievement.gameId, topology, levelId));
          return entitlement?.orders.includes(achievement.order) ?? false;
        });
      }
      if (achievement.kind === 'record' && section.kind === 'highScore') {
        return section.best.score >= achievement.score;
      }
      return false;
    });
}

function key(gameId: string, levelId: string): string {
  return `${gameId}\u0000${levelId}`;
}

function entitlementKey(gameId: string, topology: string, levelId: string): string {
  return `${gameId}\u0000${topology}\u0000${levelId}`;
}
