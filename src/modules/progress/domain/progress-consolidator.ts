import type {
  FitAttempt,
  GameId,
  GameProgress,
  HighScoreBest,
  LevelAttempt,
  Section,
  SortAttempt,
} from './progress.js';
import { RankedResults } from './ranked-results.js';

type Result = HighScoreBest | LevelAttempt;

/**
 * The key that orders two results of a variant: the smaller key is the better result. It is the criterion of the
 * ranking too (RN-COM-101 to 103), and the last element is the instant, so a tie goes to the earliest (RN-COM-105).
 */
function sortKey(gameId: GameId, result: Result): number[] {
  const instant = Date.parse(result.achievedAt);
  switch (gameId) {
    case 'hexa-fit': {
      const fit = result as FitAttempt;
      return [-fit.stars, fit.timeMs, fit.moves, instant]; // stars desc, time asc, moves asc
    }
    case 'hexa-sort': {
      const sort = result as SortAttempt;
      return [sort.moves, -sort.score, instant]; // moves asc, score desc
    }
    default:
      return [-(result as HighScoreBest).score, instant]; // record: score desc
  }
}

function compareKeys(a: readonly number[], b: readonly number[]): number {
  for (let index = 0; index < a.length; index++) {
    const difference = (a[index] as number) - (b[index] as number);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * The better of two results, taken as a whole (RN-COM-83). When they are equal in every criterion the one with
 * the smaller date text wins, so the answer does not depend on the order of the arguments (RN-COM-84).
 */
function better<T extends Result>(gameId: GameId, a: T, b: T): T {
  const order = compareKeys(sortKey(gameId, a), sortKey(gameId, b));
  if (order !== 0) return structuredClone(order < 0 ? a : b);
  return structuredClone(a.achievedAt <= b.achievedAt ? a : b);
}

/** The better of two optional results; a missing one loses to any other. */
function betterOf<T extends Result>(
  gameId: GameId,
  a: T | undefined,
  b: T | undefined,
): T | undefined {
  return a === undefined || b === undefined ? structuredClone(a ?? b) : better(gameId, a, b);
}

/** The levels of both: the union, and in a level of both the better attempt (RN-COM-83). */
function mergeLevels(
  gameId: GameId,
  a: Readonly<Record<string, LevelAttempt>>,
  b: Readonly<Record<string, LevelAttempt>>,
): Record<string, LevelAttempt> {
  const levels: Record<string, LevelAttempt> = {};
  for (const id of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    levels[id] = betterOf(gameId, a[id], b[id]) as LevelAttempt;
  }
  return levels;
}

/**
 * Two sections of one topology. The results and the results without powers are combined apart, each with the same
 * rule (RN-COM-116), and `ranked` is left out when it is the same as the results (RankedResults.canonical).
 */
function consolidateSections(gameId: GameId, a: Section, b: Section): Section {
  if (a.kind === 'highScore' && b.kind === 'highScore') {
    const rankedBest = betterOf(
      gameId,
      RankedResults.ofRecord(a).best,
      RankedResults.ofRecord(b).best,
    );
    return RankedResults.canonical({
      kind: 'highScore',
      best: better(gameId, a.best, b.best),
      ranked: rankedBest === undefined ? {} : { best: rankedBest },
    });
  }
  if (a.kind === 'levels' && b.kind === 'levels') {
    return RankedResults.canonical({
      kind: 'levels',
      levels: mergeLevels(gameId, a.levels, b.levels),
      ranked: {
        levels: mergeLevels(
          gameId,
          RankedResults.ofLevels(a).levels,
          RankedResults.ofLevels(b).levels,
        ),
      },
    });
  }
  throw new Error('The sections of one topology have different shapes');
}

/**
 * Consolidation of the progress (RN-COM-83, 84; D-49; the reference is `check_contracts.py`, ARQ-S-03): the
 * levels completed are the union, the record is the maximum, and the best attempt of each level is the better of
 * the two according to the criterion of the variant, taken whole. The results without powers are combined apart
 * with the same rule (RN-COM-116). It only improves, it does not depend on the
 * order of the arguments, and combining the same progress again changes nothing, so it is safe to send only what
 * changed and to retry. It never changes its arguments and does not share objects with them.
 */
export const ProgressConsolidator = {
  consolidate(a: GameProgress, b: GameProgress): GameProgress {
    if (a.gameId !== b.gameId) throw new Error('Progress of different variants cannot be combined');

    const sections: Record<string, Section> = {};
    for (const topology of [
      ...new Set([...Object.keys(a.sections), ...Object.keys(b.sections)]),
    ].sort()) {
      const left = a.sections[topology];
      const right = b.sections[topology];
      sections[topology] =
        left === undefined || right === undefined
          ? RankedResults.canonical(structuredClone((left ?? right) as Section))
          : consolidateSections(a.gameId, left, right);
    }
    return { gameId: a.gameId, sections };
  },
} as const;
