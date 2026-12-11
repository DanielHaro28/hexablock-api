/** The closed list of variants (`gameId` of the contract, SEC-API-06). */
export type GameId = 'hexa-lines' | 'hexa-fit' | 'hexa-sort' | 'hexa-merge';

/** The variants whose progress is a record, and the ones whose progress is a list of levels (D-45). */
export const HIGH_SCORE_GAMES: readonly GameId[] = ['hexa-lines', 'hexa-merge'];
export const LEVEL_GAMES: readonly GameId[] = ['hexa-fit', 'hexa-sort'];

/** Every variant: the values a `gameId` of a route may take. */
export const GAME_IDS: readonly GameId[] = [...HIGH_SCORE_GAMES, ...LEVEL_GAMES];

/** Best result of a variant without levels: the record (`highScoreSection` of the contract). */
export interface HighScoreBest {
  readonly score: number;
  readonly achievedAt: string;
}

/** Best attempt of a Hexa Fit level (`fitAttempt`): stars desc, time asc, moves asc (RN-COM-102). */
export interface FitAttempt {
  readonly stars: number;
  readonly timeMs: number;
  readonly moves: number;
  readonly achievedAt: string;
}

/** Best attempt of a Hexa Sort level (`sortAttempt`): moves asc, score desc (RN-COM-103). */
export interface SortAttempt {
  readonly moves: number;
  readonly score: number;
  readonly achievedAt: string;
}

export type LevelAttempt = FitAttempt | SortAttempt;

/** The record without powers (RN-COM-116); without `best`, no game without powers reached a record yet. */
export interface RankedRecord {
  readonly best?: HighScoreBest;
}

/**
 * The best attempt without powers of each level (RN-COM-116). A level of the section that is not here was completed
 * only with powers; every level here is also a level of the section.
 */
export interface RankedLevels {
  readonly levels: Readonly<Record<string, LevelAttempt>>;
}

/**
 * A section may leave out `ranked`: then its results are also the ones without powers (progress.schema.json). That
 * is how the progress of an app without powers reads, and how the server stores a section whose results are equal.
 */
export interface HighScoreSection {
  readonly kind: 'highScore';
  readonly best: HighScoreBest;
  readonly ranked?: RankedRecord;
}

/** A level is completed if it appears here; its value is the best attempt (RN-COM-80). */
export interface LevelsSection {
  readonly kind: 'levels';
  readonly levels: Readonly<Record<string, LevelAttempt>>;
  readonly ranked?: RankedLevels;
}

export type Section = HighScoreSection | LevelsSection;

/** The progress of one user in one variant: one section per topology (D-27). */
export interface GameProgress {
  readonly gameId: GameId;
  readonly sections: Readonly<Record<string, Section>>;
}
