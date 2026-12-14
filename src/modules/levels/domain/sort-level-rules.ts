import type { DomainIssue, DomainPathSegment } from '../../../common/domain/domain-error.js';
import type { LevelTopology } from './level-topologies.js';
import { CELL_LENGTH, type Cell, cellKey, defaultSortBoard } from './topology-geometry.js';

export interface SortStack {
  cell: Cell;
  /** Tiles from bottom to top (RN-HS-01). */
  stack: string[];
}

/** A modifier on one cell that goes away after `goals` goals in the cells next to it (RN-HS-102, RN-HS-104). */
export interface SortCountdownCell {
  cell: Cell;
  /** The n of the rule: 1 to 3 (the schema says so). */
  goals: number;
}

/** The `variant` section of a Hexa Sort level (RN-HS-11, `sortVariant` of `level.schema.json`). */
export interface SortVariant {
  goals: number;
  palette: string[];
  seed: number;
  generation: { minHeight: number; maxHeight: number; maxBlocks: number };
  /** A custom board; without it the default board of the topology is used. */
  board?: Cell[];
  initialStacks?: SortStack[];
  /** Wasps, each on an initial stack (RN-HS-102). */
  wasps?: SortCountdownCell[];
  /** Cells where a goal is worth 200 points (RN-HS-103). */
  honeyCells?: Cell[];
  /** Covered combs: closed cells (RN-HS-104). */
  covered?: SortCountdownCell[];
}

/** A block of this many tiles or more on top of a stack is already complete (RN-HS-12). */
const MAX_TOP_BLOCK = 9;

/** The tiles of the block on top: the last colour, as many times as it repeats at the end. */
function topBlockSize(stack: readonly string[]): number {
  const top = stack.at(-1);
  let size = 0;
  for (let index = stack.length - 1; index >= 0 && stack[index] === top; index--) size++;
  return size;
}

/** One cell named by a modifier of the level, with its logical path. */
interface ModifierCell {
  kind: 'wasp' | 'honey' | 'covered';
  cell: Cell;
  path: readonly DomainPathSegment[];
}

/** The cells of the modifiers of RN-HS-13, in the order of the level. */
function modifierCells(variant: SortVariant): ModifierCell[] {
  return [
    ...(variant.wasps ?? []).map(({ cell }, index): ModifierCell => ({
      kind: 'wasp',
      cell,
      path: ['variant', 'wasps', index, 'cell'],
    })),
    ...(variant.honeyCells ?? []).map((cell, index): ModifierCell => ({
      kind: 'honey',
      cell,
      path: ['variant', 'honeyCells', index],
    })),
    ...(variant.covered ?? []).map(({ cell }, index): ModifierCell => ({
      kind: 'covered',
      cell,
      path: ['variant', 'covered', index, 'cell'],
    })),
  ];
}

/**
 * The structural rules of a Hexa Sort level (RN-HS-12 and RN-HS-13; goals, the palette and the n of a modifier are
 * in the schema): the generation parameters are coherent; the initial stacks are inside the board, have colours
 * of the palette, none has a top block of 10 tiles or more, and at least one cell stays empty; and the modifiers
 * are on cells of the board, each cell once, a wasp on an initial stack, a honey cell and a covered comb on a cell
 * without one, and the covered combs leave an empty cell. Each problem has its logical path and a `code`:
 * `rn-hs-12-<part>`, `rn-hs-13-<part>`, or `cell-dimension` and `duplicate-cell` for the cells themselves.
 *
 * A level with topology `any` has no board, no stacks and no modifiers (the schema says so), so only the
 * generation counts. When a cell has the wrong number of coordinates only that is reported, because the other
 * rules cannot read it.
 */
export function checkSortStructure(topology: LevelTopology, variant: SortVariant): DomainIssue[] {
  const issues: DomainIssue[] = [];

  if (variant.generation.minHeight > variant.generation.maxHeight) {
    issues.push({ path: ['variant', 'generation'], code: 'rn-hs-12-generation' });
  }
  if (topology === 'any') return issues;

  const stacks = variant.initialStacks ?? [];
  const modifiers = modifierCells(variant);
  const cellLength = CELL_LENGTH[topology];

  const dimensionIssues: DomainIssue[] = [];
  const customBoard = variant.board;
  customBoard?.forEach((cell, index) => {
    if (cell.length !== cellLength) {
      dimensionIssues.push({ path: ['variant', 'board', index], code: 'cell-dimension' });
    }
  });
  stacks.forEach((stack, index) => {
    if (stack.cell.length !== cellLength) {
      dimensionIssues.push({
        path: ['variant', 'initialStacks', index, 'cell'],
        code: 'cell-dimension',
      });
    }
  });
  for (const { cell, path } of modifiers) {
    if (cell.length !== cellLength) dimensionIssues.push({ path, code: 'cell-dimension' });
  }
  if (dimensionIssues.length > 0) return dimensionIssues;

  const board = new Set<string>();
  const boardCells = customBoard ?? defaultSortBoard(topology);
  boardCells.forEach((cell, index) => {
    const key = cellKey(cell);
    if (board.has(key)) {
      issues.push({ path: ['variant', 'board', index], code: 'duplicate-cell' });
    }
    board.add(key);
  });

  const palette = new Set(variant.palette);
  const occupied = new Set<string>();
  stacks.forEach((stack, index) => {
    const basePath: DomainPathSegment[] = ['variant', 'initialStacks', index];
    const key = cellKey(stack.cell);
    if (!board.has(key)) issues.push({ path: [...basePath, 'cell'], code: 'rn-hs-12-board' });
    if (occupied.has(key)) issues.push({ path: [...basePath, 'cell'], code: 'duplicate-cell' });
    occupied.add(key);

    stack.stack.forEach((color, tile) => {
      if (!palette.has(color)) {
        issues.push({ path: [...basePath, 'stack', tile], code: 'rn-hs-12-color' });
      }
    });
    if (topBlockSize(stack.stack) > MAX_TOP_BLOCK) {
      issues.push({ path: [...basePath, 'stack'], code: 'rn-hs-12-top' });
    }
  });

  const emptyCells = [...board].filter((key) => !occupied.has(key));
  if (emptyCells.length === 0) {
    issues.push({ path: ['variant', 'initialStacks'], code: 'rn-hs-12-empty' });
  }

  checkModifiers(modifiers, board, occupied, emptyCells, issues);

  return issues;
}

/**
 * RN-HS-13: every cell of a modifier is on the board and carries one modifier only; a wasp is on an initial stack,
 * and a honey cell or a covered comb is on a cell without one; and, not counting the covered combs, a cell stays
 * empty (RN-HS-12, a covered comb is not an empty cell for the defeat, RN-HS-104). When the stacks alone already
 * fill the board, only RN-HS-12 is reported.
 */
function checkModifiers(
  modifiers: readonly ModifierCell[],
  board: ReadonlySet<string>,
  stacks: ReadonlySet<string>,
  emptyCells: readonly string[],
  issues: DomainIssue[],
): void {
  const marked = new Set<string>();
  const covered = new Set<string>();
  for (const { kind, cell, path } of modifiers) {
    const key = cellKey(cell);
    if (!board.has(key)) issues.push({ path, code: 'rn-hs-13-board' });
    if (marked.has(key)) issues.push({ path, code: 'duplicate-cell' });
    marked.add(key);

    if (kind === 'wasp' && !stacks.has(key)) issues.push({ path, code: 'rn-hs-13-wasp' });
    if (kind !== 'wasp' && stacks.has(key)) issues.push({ path, code: 'rn-hs-13-stack' });
    if (kind === 'covered') covered.add(key);
  }

  if (emptyCells.length > 0 && emptyCells.every((key) => covered.has(key))) {
    issues.push({ path: ['variant', 'covered'], code: 'rn-hs-13-empty' });
  }
}
