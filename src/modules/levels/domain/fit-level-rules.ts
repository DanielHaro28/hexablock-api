import type { DomainIssue, DomainPathSegment } from '../../../common/domain/domain-error.js';
import type { Topology } from './level-topologies.js';
import {
  CELL_LENGTH,
  type Cell,
  cellKey,
  isConnected,
  isTranslationOf,
} from './topology-geometry.js';

export interface FitPiece {
  id: string;
  color: string;
  /** Normalized cells in the initial orientation (RN-HF-11). */
  shape: Cell[];
  /** Starts placed in its cells of the solution and does not move (RN-HF-100). */
  anchored?: boolean;
  /** Does not go in the figure, so it has no cells in the solution (RN-HF-101). */
  spare?: boolean;
  /** Cannot be rotated: the solution places it in its initial orientation (RN-HF-102). */
  noRotate?: boolean;
}

/** The `variant` section of a Hexa Fit level (RN-HF-11, `fitVariant` of `level.schema.json`). */
export interface FitVariant {
  figure: Cell[];
  pieces: FitPiece[];
  starThresholds: { moves: number; timeMs: number };
  /** Piece id -> the absolute cells it covers in the figure. */
  solution: Record<string, Cell[]>;
}

/** Cells whose numbers do not match the topology, and cells repeated inside one list. */
function checkCellList(
  topology: Topology,
  cells: readonly Cell[],
  at: readonly DomainPathSegment[],
  issues: DomainIssue[],
  options: { duplicates: boolean },
): void {
  const seen = new Set<string>();
  cells.forEach((cell, index) => {
    if (cell.length !== CELL_LENGTH[topology]) {
      issues.push({ path: [...at, index], code: 'cell-dimension' });
    } else if (options.duplicates) {
      const key = cellKey(cell);
      if (seen.has(key)) issues.push({ path: [...at, index], code: 'duplicate-cell' });
      seen.add(key);
    }
  });
}

/**
 * The structural rules of a Hexa Fit level, the ones the backend checks (RN-COM-76, D-19): the cells fit the
 * topology, RN-HF-12 a to e and g, and the modifiers of RN-HF-14 (a and d count only the pieces that are not
 * spare, a spare piece has no cells in the solution, h and i, and no piece is anchored and spare at once). Rule f
 * (the solution of each piece is a turned and moved copy of its shape) needs rotations, so the validator of the
 * app checks it before the level is published; h needs no rotation, only a move, so it is checked here.
 *
 * The schema was already checked, so the shapes are right (1 to 6 cells, thresholds that are numbers). Every
 * problem is reported, each with its logical path and the id of the rule as its `code` (`rn-hf-12-d`); when a
 * cell has the wrong number of coordinates only that is reported, because the other rules cannot read it.
 */
export function checkFitStructure(topology: Topology, variant: FitVariant): DomainIssue[] {
  const issues: DomainIssue[] = [];

  // Cells that the other rules can read
  checkCellList(topology, variant.figure, ['variant', 'figure'], issues, { duplicates: true });
  variant.pieces.forEach((piece, index) => {
    checkCellList(topology, piece.shape, ['variant', 'pieces', index, 'shape'], issues, {
      duplicates: true,
    });
  });
  for (const [id, cells] of Object.entries(variant.solution)) {
    checkCellList(topology, cells, ['variant', 'solution', id], issues, {
      duplicates: true,
    });
  }
  if (issues.some((issue) => issue.code === 'cell-dimension')) {
    return issues.filter((issue) => issue.code === 'cell-dimension');
  }

  const figure = new Set(variant.figure.map(cellKey));

  // (a) the areas of the pieces that go in the figure add up to the area of the figure (RN-HF-14)
  const piecesArea = variant.pieces
    .filter((piece) => piece.spare !== true)
    .reduce((sum, piece) => sum + piece.shape.length, 0);
  if (piecesArea !== figure.size) issues.push({ path: ['variant', 'pieces'], code: 'rn-hf-12-a' });

  // (b) each piece is one connected shape
  variant.pieces.forEach((piece, index) => {
    if (!isConnected(topology, piece.shape)) {
      issues.push({
        path: ['variant', 'pieces', index, 'shape'],
        code: 'rn-hf-12-b',
      });
    }
  });

  // (c) the ids of the pieces are unique
  const ids = new Set<string>();
  variant.pieces.forEach((piece, index) => {
    if (ids.has(piece.id)) {
      issues.push({ path: ['variant', 'pieces', index, 'id'], code: 'rn-hf-12-c' });
    }
    ids.add(piece.id);
  });

  checkSolution(topology, variant, ids, figure, issues);
  checkModifiers(variant, issues);

  // (g) the thresholds are coherent (RN-HF-63)
  if (variant.starThresholds.moves < variant.pieces.length) {
    issues.push({ path: ['variant', 'starThresholds', 'moves'], code: 'rn-hf-12-g' });
  }
  if (variant.starThresholds.timeMs <= 0) {
    issues.push({ path: ['variant', 'starThresholds', 'timeMs'], code: 'rn-hf-12-g' });
  }

  return issues;
}

/**
 * (d) and (e): where each piece goes in the reference solution. A spare piece goes nowhere (RN-HF-14 d), and a
 * piece without rotation goes in its initial orientation (RN-HF-14 h).
 */
function checkSolution(
  topology: Topology,
  variant: FitVariant,
  pieceIds: ReadonlySet<string>,
  figure: ReadonlySet<string>,
  issues: DomainIssue[],
): void {
  for (const id of Object.keys(variant.solution)) {
    if (!pieceIds.has(id)) {
      issues.push({ path: ['variant', 'solution', id], code: 'rn-hf-12-d' });
    }
  }

  // The first piece of each id: a repeated id was already reported by (c), so its cells are checked once
  const firstOfId = new Map<string, FitPiece>();
  for (const piece of variant.pieces) {
    if (!firstOfId.has(piece.id)) firstOfId.set(piece.id, piece);
  }

  const covered = new Set<string>();
  let missingEntry = false;
  for (const piece of variant.pieces) {
    // A repeated id was already reported by (c); its cells are checked once
    if (piece !== variant.pieces.find((other) => other.id === piece.id)) continue;

    const hasEntry = Object.hasOwn(variant.solution, piece.id);
    if (piece.spare === true) {
      if (hasEntry) {
        issues.push({ path: ['variant', 'solution', piece.id], code: 'rn-hf-14-d' });
      }
      continue;
    }
    if (!hasEntry) {
      missingEntry = true;
      continue;
    }
    if (firstOfId.get(piece.id) !== piece) continue;

    const cells = variant.solution[piece.id] as Cell[];
    if (cells.length !== piece.shape.length) {
      issues.push({ path: ['variant', 'solution', piece.id], code: 'rn-hf-12-e' });
    } else if (piece.noRotate === true && !isTranslationOf(topology, piece.shape, cells)) {
      issues.push({ path: ['variant', 'solution', piece.id], code: 'rn-hf-14-h' });
    }
    cells.forEach((cell, index) => {
      const key = cellKey(cell);
      if (!figure.has(key) || covered.has(key)) {
        issues.push({
          path: ['variant', 'solution', piece.id, index],
          code: 'rn-hf-12-d',
        });
      }
      covered.add(key);
    });
  }

  if (missingEntry) issues.push({ path: ['variant', 'solution'], code: 'rn-hf-12-e' });
  if ([...figure].some((key) => !covered.has(key))) {
    issues.push({ path: ['variant', 'solution'], code: 'rn-hf-12-d' });
  }
}

/** RN-HF-14: no piece is anchored and spare at once, and (i) a piece is left that is neither. */
function checkModifiers(variant: FitVariant, issues: DomainIssue[]): void {
  variant.pieces.forEach((piece, index) => {
    if (piece.anchored === true && piece.spare === true) {
      issues.push({
        path: ['variant', 'pieces', index],
        code: 'rn-hf-14-anchored-spare',
      });
    }
  });
  if (variant.pieces.every((piece) => piece.anchored === true || piece.spare === true)) {
    issues.push({ path: ['variant', 'pieces'], code: 'rn-hf-14-i' });
  }
}
