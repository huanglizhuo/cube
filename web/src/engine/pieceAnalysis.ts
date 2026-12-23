/**
 * Cubie classification, per-type progress breakdown, and Piece Finder.
 *
 * Zero DOM, React, or Three.js dependencies.
 */

import type { PuzzleDef } from './puzzleDef';

export interface CubieInfo {
  /** Dense cubie index [0..def.nCubies-1] */
  cubieIndex: number;
  /** Original raw MergeFind ID from .mc4d */
  rawCubieId: number;
  /** Number of stickers (colors) on this cubie (1/2/3/4+) */
  colorCount: number;
  /** Sticker indices belonging to this cubie slot */
  stickers: number[];
  /** Sorted home face color indices for this slot */
  homeColors: number[];
  /** Sorted current sticker color indices occupying this slot */
  currentColors: number[];
  /** Face indices where this cubie slot lives */
  currentFaces: number[];
  /** True iff every sticker on this slot matches its home face color */
  isSolved: boolean;
  /** True iff the multiset of colors on this slot matches its home color multiset */
  isInHomePosition: boolean;
}

export interface PieceTypeProgress {
  colorCount: number;
  total: number;
  solved: number;
  percent: number;
}

export interface ProgressBreakdown {
  totalCubies: number;
  solvedCubies: number;
  percent: number;
  byColorCount: PieceTypeProgress[];
}

export interface FindPiecesOptions {
  /** When true, require exact color-set equality (and same color count). Defaults to false (contains all selected). */
  exact?: boolean;
}

function sameSortedArrays(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function getCubieColorCount(def: PuzzleDef, cubieIndex: number): number {
  return def.cubieColorCount[cubieIndex];
}

export function getAvailableColorCounts(def: PuzzleDef): number[] {
  const counts = new Set<number>();
  for (let c = 0; c < def.nCubies; c++) {
    counts.add(def.cubieColorCount[c]);
  }
  return Array.from(counts).sort((a, b) => a - b);
}

/**
 * Computes full classification and solved/position status for every cubie slot.
 */
export function analyzeCubies(def: PuzzleDef, state: ArrayLike<number>): CubieInfo[] {
  const s2f = def.sticker2face;
  const result: CubieInfo[] = new Array(def.nCubies);

  for (let c = 0; c < def.nCubies; c++) {
    const stickers = def.cubieToStickers[c];
    const homeColors = def.cubieHomeColors[c];
    const currentColors: number[] = new Array(stickers.length);
    const currentFaces: number[] = new Array(stickers.length);
    let isSolved = true;

    for (let i = 0; i < stickers.length; i++) {
      const s = stickers[i];
      const f = s2f[s];
      const col = state[s];
      currentFaces[i] = f;
      currentColors[i] = col;
      if (col !== f) isSolved = false;
    }

    currentColors.sort((a, b) => a - b);
    currentFaces.sort((a, b) => a - b);
    const isInHomePosition = isSolved || sameSortedArrays(homeColors, currentColors);

    result[c] = {
      cubieIndex: c,
      rawCubieId: def.cubieIds[c],
      colorCount: stickers.length,
      stickers,
      homeColors,
      currentColors,
      currentFaces,
      isSolved,
      isInHomePosition,
    };
  }

  return result;
}

/**
 * Computes solved cubie counts and percentages grouped by piece color count (1/2/3/4+).
 */
export function computeProgressBreakdown(
  def: PuzzleDef,
  state: ArrayLike<number>,
): ProgressBreakdown {
  const map = new Map<number, { total: number; solved: number }>();
  const s2f = def.sticker2face;
  let solvedCubies = 0;

  for (let c = 0; c < def.nCubies; c++) {
    const stickers = def.cubieToStickers[c];
    const colorCount = stickers.length;
    let isSolved = true;
    for (let i = 0; i < colorCount; i++) {
      const s = stickers[i];
      if (state[s] !== s2f[s]) {
        isSolved = false;
        break;
      }
    }
    let entry = map.get(colorCount);
    if (!entry) {
      entry = { total: 0, solved: 0 };
      map.set(colorCount, entry);
    }
    entry.total++;
    if (isSolved) {
      entry.solved++;
      solvedCubies++;
    }
  }

  const byColorCount: PieceTypeProgress[] = Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([colorCount, { total, solved }]) => ({
      colorCount,
      total,
      solved,
      percent: total === 0 ? 100 : (solved / total) * 100,
    }));

  return {
    totalCubies: def.nCubies,
    solvedCubies,
    percent: def.nCubies === 0 ? 100 : (solvedCubies / def.nCubies) * 100,
    byColorCount,
  };
}

/**
 * Piece Finder: finds cubies whose CURRENT sticker colors match `selectedColors`.
 * - Default (`exact: false`): cubie contains every selected color.
 * - `exact: true`: cubie's color multiset exactly matches `selectedColors`.
 */
export function findPiecesByColors(
  def: PuzzleDef,
  state: ArrayLike<number>,
  selectedColors: readonly number[],
  options: FindPiecesOptions = {},
): CubieInfo[] {
  if (selectedColors.length === 0) return [];
  const exact = options.exact ?? false;
  const targetSorted = [...selectedColors].sort((a, b) => a - b);
  const cubies = analyzeCubies(def, state);

  return cubies.filter((cubie) => {
    if (exact) {
      return sameSortedArrays(cubie.currentColors, targetSorted);
    }
    // Multiset containment check on sorted arrays.
    let i = 0;
    let j = 0;
    while (i < cubie.currentColors.length && j < targetSorted.length) {
      if (cubie.currentColors[i] === targetSorted[j]) {
        i++;
        j++;
      } else if (cubie.currentColors[i] < targetSorted[j]) {
        i++;
      } else {
        return false;
      }
    }
    return j === targetSorted.length;
  });
}

/**
 * Counts how many cubies exist for each color count (e.g. 2^4 -> {4: 16}, 3^4 -> {1: 8, 2: 24, 3: 32, 4: 16}).
 */
export function countCubiesByColorCount(def: PuzzleDef): Record<number, number> {
  const counts: Record<number, number> = {};
  for (let c = 0; c < def.nCubies; c++) {
    const n = def.cubieColorCount[c];
    counts[n] = (counts[n] ?? 0) + 1;
  }
  return counts;
}
