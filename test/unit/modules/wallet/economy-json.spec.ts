import { describe, expect, it } from '@jest/globals';
import {
  economyConfig,
  levelAchievement,
  levelReward,
  recordAchievement,
  recordReward,
  type GameReward,
} from '../../../../src/modules/wallet/domain/economy.js';
import { mapEconomyConfig } from '../../../../src/modules/wallet/infrastructure/economy-json-mapper.js';
import { MalformedFileError } from '../../../../src/modules/wallet/domain/malformed-file.error.js';
import { EconomyMother } from '../../../support/mothers/economy.mother.js';

// The configuration and its reader are pure, so they are tested directly with the real file of
// `prisma/seed/economy/` (ESTRATEGIA-PRUEBAS §5.1), the same one the app reads.

describe('RN-ECO-11 · the economy file of the build', () => {
  it('should_read_the_starting_gift_the_powers_per_game_and_the_four_rewards_when_the_real_file_is_parsed', () => {
    // Act
    const config = EconomyMother.config();

    // Assert
    expect(config).toEqual({
      startingGift: 50,
      powersPerGame: 3,
      rewards: new Map<string, GameReward>([
        ['hexa-sort', levelReward({ perLevel: 10, levelField: 'goals', perFieldUnit: 1 })],
        ['hexa-fit', levelReward({ perLevel: 10, perStar: 5 })],
        ['hexa-lines', recordReward({ divisor: 1000, cap: 25 })],
        ['hexa-merge', recordReward({ divisor: 1000, cap: 25 })],
      ]),
      achievements: [
        levelAchievement({ gameId: 'hexa-sort', order: 5, item: 'sort-hammer' }),
        levelAchievement({ gameId: 'hexa-fit', order: 5, item: 'fit-eye' }),
        recordAchievement({ gameId: 'hexa-lines', score: 5000, item: 'lines-bomb' }),
        recordAchievement({ gameId: 'hexa-merge', score: 5000, item: 'merge-broom' }),
      ],
    });
  });

  it.each<[string, unknown]>([
    ['the file is not an object', []],
    ['the starting gift is missing', EconomyMother.json({ startingGift: undefined })],
    ['the achievements are not a list', EconomyMother.json({ achievements: {} })],
    [
      'a reward has an unknown kind',
      EconomyMother.json({ rewards: { 'hexa-fit': { kind: 'stars' } } }),
    ],
    ['a reward is not an object', EconomyMother.json({ rewards: { 'hexa-fit': 10 } })],
    [
      'a record reward has no cap',
      EconomyMother.json({ rewards: { 'hexa-lines': { kind: 'record', divisor: 1000 } } }),
    ],
    [
      'a level field is a number',
      EconomyMother.json({ rewards: { 'hexa-sort': { kind: 'levels', levelField: 3 } } }),
    ],
    [
      'a part of a level reward is a text',
      EconomyMother.json({ rewards: { 'hexa-fit': { kind: 'levels', perStar: '5' } } }),
    ],
    [
      'an achievement names neither a level nor a record',
      EconomyMother.json({ achievements: [{ gameId: 'hexa-fit', item: 'fit-eye' }] }),
    ],
    ['the starting gift is negative', EconomyMother.json({ startingGift: -1 })],
    ['a game allows no powers', EconomyMother.json({ powersPerGame: 0 })],
  ])('should_fail_with_a_malformed_file_when_%s', (_case, json) => {
    // Act
    const parse = () => mapEconomyConfig(json);

    // Assert
    expect(parse).toThrow(MalformedFileError);
  });
});

describe('RN-ECO-11 · values the configuration rejects', () => {
  it.each<[string, () => unknown]>([
    ['a part of a level reward is negative', () => levelReward({ perLevel: -1 })],
    ['a level reward counts units without a field', () => levelReward({ perFieldUnit: 1 })],
    ['the level field is empty', () => levelReward({ levelField: '' })],
    ['a record reward divides by zero', () => recordReward({ divisor: 0, cap: 25 })],
    ['a record reward has a negative cap', () => recordReward({ divisor: 1000, cap: -1 })],
    [
      'a level achievement has no game',
      () => levelAchievement({ gameId: '', order: 5, item: 'fit-eye' }),
    ],
    [
      'a level achievement has no item',
      () => levelAchievement({ gameId: 'hexa-fit', order: 5, item: '' }),
    ],
    [
      'a level achievement is in place 0',
      () => levelAchievement({ gameId: 'hexa-fit', order: 0, item: 'fit-eye' }),
    ],
    [
      'a record achievement needs no points',
      () => recordAchievement({ gameId: 'hexa-lines', score: 0, item: 'x' }),
    ],
    [
      'the powers per game are not an integer',
      () => economyConfig({ ...EconomyMother.config(), powersPerGame: 1.5 }),
    ],
  ])('should_fail_when_%s', (_case, build) => {
    // Act + Assert
    expect(build).toThrow(RangeError);
  });
});
