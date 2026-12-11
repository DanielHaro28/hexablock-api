import {
  economyConfig,
  levelAchievement,
  levelReward,
  recordAchievement,
  recordReward,
  type Achievement,
  type EconomyConfig,
  type GameReward,
} from './economy.js';
import { MalformedFileError } from './malformed-file.error.js';

type Json = Readonly<Record<string, unknown>>;

/**
 * The economy configuration in the parsed JSON of `economy.json` (RN-ECO-11, 14, RN-POD-10, D-274), the same file
 * the app reads (`EconomyConfigMapper`), with the same rules: each game has the reward its `kind` names (`levels`,
 * whose missing parts are 0, or `record`), and an achievement names the `level` (its order) or the `record` it
 * needs. Pure: reading the file is the job of an adapter.
 * @throws MalformedFileError if the JSON does not have this shape or a value is rejected by the configuration.
 */
export function parseEconomyConfig(json: unknown): EconomyConfig {
  try {
    if (!isObject(json)) throw malformed('not an object');
    const { startingGift, powersPerGame, rewards, achievements } = json;
    if (!isInteger(startingGift) || !isInteger(powersPerGame) || !isObject(rewards)) {
      throw malformed('missing startingGift, powersPerGame or rewards');
    }
    if (!Array.isArray(achievements)) throw malformed('missing achievements');
    return economyConfig({
      startingGift,
      powersPerGame,
      rewards: new Map(
        Object.entries(rewards).map(([gameId, reward]) => [gameId, parseReward(gameId, reward)]),
      ),
      achievements: achievements.map(parseAchievement),
    });
  } catch (error) {
    if (error instanceof RangeError) throw malformed(error.message);
    throw error;
  }
}

function parseReward(gameId: string, json: unknown): GameReward {
  if (!isObject(json)) throw malformed(`malformed reward of ${gameId}`);
  if (json['kind'] === 'levels') {
    const levelField = json['levelField'] ?? null;
    if (levelField !== null && typeof levelField !== 'string') {
      throw malformed(`malformed levelField of ${gameId}`);
    }
    return levelReward({
      perLevel: optionalInteger(json, 'perLevel'),
      perStar: optionalInteger(json, 'perStar'),
      levelField,
      perFieldUnit: optionalInteger(json, 'perFieldUnit'),
    });
  }
  const { divisor, cap } = json;
  if (json['kind'] === 'record' && isInteger(divisor) && isInteger(cap))
    return recordReward({ divisor, cap });
  throw malformed(`malformed reward of ${gameId}`);
}

function parseAchievement(json: unknown): Achievement {
  if (isObject(json) && typeof json['gameId'] === 'string' && typeof json['item'] === 'string') {
    const { gameId, item, level, record } = json;
    if (isInteger(level)) return levelAchievement({ gameId, order: level, item });
    if (isInteger(record)) return recordAchievement({ gameId, score: record, item });
  }
  throw malformed('malformed achievement');
}

function optionalInteger(json: Json, key: string): number {
  const value = json[key] ?? 0;
  if (!isInteger(value)) throw malformed(`malformed ${key}`);
  return value;
}

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInteger(value: unknown): value is number {
  return Number.isInteger(value);
}

function malformed(reason: string): MalformedFileError {
  return new MalformedFileError('economy', reason);
}
