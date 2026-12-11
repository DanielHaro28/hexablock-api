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

/** What the progress of a profile earns: the honey and the free uses of the achievements reached, by power. */
export interface Earnings {
  /** The honey earned (RN-ECO-10). */
  readonly earned: number;
  /** How many free uses of each power the achievements give (RN-ECO-14). */
  readonly gifts: ReadonlyMap<string, number>;
}

/** The definitions by `gameId` and level id. */
type Definitions = ReadonlyMap<string, RewardLevel>;

/**
 * Adds up the reward table over every game and cell shape of a profile (RN-ECO-10, 11) and finds the achievements it
 * reached (RN-ECO-14). A pure function of the consolidated progress, the level definitions and the configuration
 * (D-262, D-274), and a port of the app's `RewardPolicy.of`: both are tested with the same examples (E-ECO-1, E-ECO-4,
 * E-ECO-5). It uses the progress of RN-COM-80, with or without powers (RN-ECO-13); since that progress only
 * improves, the honey only goes up (RN-ECO-12).
 *
 * The number `levelField` of a level reward counts only when it is a positive integer; otherwise it adds 0. A
 * completed level whose definition is not in `levels` earns only its level and star parts and does not reach a level
 * achievement.
 *
 * @throws Error if the shape of a game's progress does not match its reward in `config`: the configuration is wrong.
 */
export function rewardOf(
  progress: readonly GameProgress[],
  levels: Iterable<RewardLevel>,
  config: EconomyConfig,
): Earnings {
  const definitions: Definitions = new Map(
    [...levels].map((level) => [key(level.gameId, level.id), level]),
  );
  let earned = config.startingGift;
  for (const game of progress) {
    const reward = config.rewards.get(game.gameId);
    if (reward === undefined) continue;
    for (const [topology, section] of Object.entries(game.sections)) {
      if (reward.kind === 'levels' && section.kind === 'levels') {
        earned += levelsHoney(reward, section.levels, game.gameId, definitions);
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
    if (reached(achievement, progress, definitions)) {
      gifts.set(achievement.item, (gifts.get(achievement.item) ?? 0) + 1);
    }
  }
  return { earned, gifts };
}

function levelsHoney(
  reward: LevelReward,
  levels: Readonly<Record<string, LevelAttempt>>,
  gameId: string,
  definitions: Definitions,
): number {
  let honey = 0;
  for (const [levelId, attempt] of Object.entries(levels)) {
    const definition = definitions.get(key(gameId, levelId));
    const field = reward.levelField === null ? undefined : definition?.variant[reward.levelField];
    const units = Number.isInteger(field) && (field as number) > 0 ? (field as number) : 0;
    const stars = 'stars' in attempt ? attempt.stars : 0;
    honey += reward.perLevel + reward.perStar * stars + reward.perFieldUnit * units;
  }
  return honey;
}

function recordHoney(reward: RecordReward, score: number): number {
  return Math.min(Math.floor(score / reward.divisor), reward.cap);
}

/** Whether some cell shape of the achievement's game reached it: each achievement counts once per profile. */
function reached(
  achievement: Achievement,
  progress: readonly GameProgress[],
  definitions: Definitions,
): boolean {
  return progress
    .filter((game) => game.gameId === achievement.gameId)
    .flatMap((game) => Object.values(game.sections))
    .some((section: Section) => {
      if (achievement.kind === 'level' && section.kind === 'levels') {
        return Object.keys(section.levels).some(
          (levelId) =>
            definitions.get(key(achievement.gameId, levelId))?.order === achievement.order,
        );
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
