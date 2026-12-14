import {
  economyConfig,
  levelAchievement,
  levelReward,
  recordAchievement,
  recordReward,
  type Achievement,
  type EconomyConfig,
  type GameReward,
} from '../domain/economy.js';
import { MalformedFileError } from '../domain/malformed-file.error.js';

type Json = Readonly<Record<string, unknown>>;

/**
 * Maps the parsed JSON of `economy.json` (RN-ECO-11, 14, RN-POD-10, D-274) into `EconomyConfig` (layer 3).
 * @throws MalformedFileError if the JSON does not have the expected shape or a value is rejected by the domain.
 */
export function mapEconomyConfig(json: unknown): EconomyConfig {
  try {
    if (!isObject(json)) throw malformed('not an object');
    const { startingGift, powersPerGame, rewards, achievements } = json;
    if (!Number.isInteger(startingGift) || !Number.isInteger(powersPerGame) || !isObject(rewards)) {
      throw malformed('missing startingGift, powersPerGame or rewards');
    }
    if (!Array.isArray(achievements)) throw malformed('missing achievements');
    return economyConfig({
      startingGift: startingGift as number,
      powersPerGame: powersPerGame as number,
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
  if (json['kind'] === 'record' && Number.isInteger(divisor) && Number.isInteger(cap)) {
    return recordReward({ divisor: divisor as number, cap: cap as number });
  }
  throw malformed(`malformed reward of ${gameId}`);
}

function parseAchievement(json: unknown): Achievement {
  if (isObject(json) && typeof json['gameId'] === 'string' && typeof json['item'] === 'string') {
    const { gameId, item, level, record } = json;
    if (Number.isInteger(level)) return levelAchievement({ gameId, order: level as number, item });
    if (Number.isInteger(record))
      return recordAchievement({ gameId, score: record as number, item });
  }
  throw malformed('malformed achievement');
}

function optionalInteger(json: Json, key: string): number {
  const value = json[key] ?? 0;
  if (!Number.isInteger(value)) throw malformed(`malformed ${key}`);
  return value as number;
}

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function malformed(reason: string): MalformedFileError {
  return new MalformedFileError('economy', reason);
}
