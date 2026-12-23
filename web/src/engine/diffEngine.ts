/**
 * Compares two puzzle states (`before` vs `after`) on a PuzzleDef and extracts:
 * - Changed stickers and affected cubies
 * - Position permutation cycles (e.g. 3-cycles, 2-swaps, 4-cycles)
 * - In-place orientation changes (flips/twists)
 * - Structured & human-readable summary
 *
 * Zero DOM, React, or Three.js dependencies.
 */

import type { PuzzleDef } from './puzzleDef';

export interface DiffCycle {
  /** Dense cubie slot indices in travel order: c[0] -> c[1] -> ... -> c[0] */
  cubieIndices: number[];
  /** Number of colors on each cubie in this cycle */
  colorCount: number;
  /** Length of the cycle (>= 2) */
  length: number;
}

export interface StickerChange {
  sticker: number;
  beforeColor: number;
  afterColor: number;
}

export interface DiffFlip {
  /** Dense cubie slot index */
  cubieIndex: number;
  colorCount: number;
  /** Sorted color set of the cubie */
  colors: number[];
  changedStickerCount: number;
  stickerChanges: StickerChange[];
}

export interface AffectedCubie {
  cubieIndex: number;
  colorCount: number;
  colors: number[];
  moved: boolean;
  flipped: boolean;
  changedStickers: number[];
}

export interface DiffSummaryPart {
  kind: 'cycle' | 'flip';
  length?: number;
  colorCount: number;
  count: number;
}

export interface StateDiff {
  hasChanges: boolean;
  changedStickerCount: number;
  changedStickers: number[];
  affectedCubies: AffectedCubie[];
  cycles: DiffCycle[];
  flips: DiffFlip[];
  /** True if multiple cubies share the same color signature (e.g. 4^4 centers/wings), limiting exact cycle tracking */
  ambiguousSignatures: boolean;
  summaryParts: DiffSummaryPart[];
  summary: string;
}

function colorSignature(stickers: readonly number[], state: ArrayLike<number>): string {
  const colors = stickers.map((s) => state[s]);
  colors.sort((a, b) => a - b);
  return colors.join(',');
}

function sortedColors(stickers: readonly number[], state: ArrayLike<number>): number[] {
  const colors = stickers.map((s) => state[s]);
  colors.sort((a, b) => a - b);
  return colors;
}

export function diffStates(
  def: PuzzleDef,
  before: ArrayLike<number>,
  after: ArrayLike<number>,
): StateDiff {
  if (before.length !== def.nStickers || after.length !== def.nStickers) {
    throw new RangeError('diffStates: state length does not match puzzle sticker count');
  }

  // 1. Collect all changed stickers.
  const changedStickers: number[] = [];
  const changedStickerSet = new Set<number>();
  for (let s = 0; s < def.nStickers; s++) {
    if (before[s] !== after[s]) {
      changedStickers.push(s);
      changedStickerSet.add(s);
    }
  }

  if (changedStickers.length === 0) {
    return {
      hasChanges: false,
      changedStickerCount: 0,
      changedStickers: [],
      affectedCubies: [],
      cycles: [],
      flips: [],
      ambiguousSignatures: false,
      summaryParts: [],
      summary: 'No changes',
    };
  }

  // 2. Build signature maps for before and after to track cubie movement.
  const beforeSigToCubies = new Map<string, number[]>();
  const afterSigToCubies = new Map<string, number[]>();
  const beforeSigs: string[] = new Array(def.nCubies);
  const afterSigs: string[] = new Array(def.nCubies);

  let ambiguousSignatures = false;

  for (let c = 0; c < def.nCubies; c++) {
    const stickers = def.cubieToStickers[c];
    const bSig = colorSignature(stickers, before);
    const aSig = colorSignature(stickers, after);
    beforeSigs[c] = bSig;
    afterSigs[c] = aSig;

    let bList = beforeSigToCubies.get(bSig);
    if (!bList) {
      bList = [];
      beforeSigToCubies.set(bSig, bList);
    }
    bList.push(c);

    let aList = afterSigToCubies.get(aSig);
    if (!aList) {
      aList = [];
      afterSigToCubies.set(aSig, aList);
    }
    aList.push(c);
  }

  // Determine destination slot for each cubie with a unique color signature.
  const movedSet = new Set<number>();
  const flippedSet = new Set<number>();
  const dest = new Int32Array(def.nCubies).fill(-1);
  const flips: DiffFlip[] = [];

  for (let c = 0; c < def.nCubies; c++) {
    const stickers = def.cubieToStickers[c];
    const stickerChanges: StickerChange[] = [];
    for (let i = 0; i < stickers.length; i++) {
      const s = stickers[i];
      if (changedStickerSet.has(s)) {
        stickerChanges.push({
          sticker: s,
          beforeColor: before[s],
          afterColor: after[s],
        });
      }
    }

    const bSig = beforeSigs[c];
    const bMatches = beforeSigToCubies.get(bSig)!;
    const aMatches = afterSigToCubies.get(bSig);

    if (bMatches.length === 1 && aMatches && aMatches.length === 1) {
      const target = aMatches[0];
      dest[c] = target;
      if (target !== c) {
        movedSet.add(c);
      } else if (stickerChanges.length > 0) {
        flippedSet.add(c);
        flips.push({
          cubieIndex: c,
          colorCount: stickers.length,
          colors: sortedColors(stickers, after),
          changedStickerCount: stickerChanges.length,
          stickerChanges,
        });
      }
    } else {
      // Duplicate color signature (e.g. inner centers/wings on 4^4+).
      if (stickerChanges.length > 0) {
        ambiguousSignatures = true;
        if (bSig !== afterSigs[c]) {
          movedSet.add(c);
        } else {
          flippedSet.add(c);
          flips.push({
            cubieIndex: c,
            colorCount: stickers.length,
            colors: sortedColors(stickers, after),
            changedStickerCount: stickerChanges.length,
            stickerChanges,
          });
        }
      }
    }
  }

  // 3. Decompose unique-signature moved cubies into disjoint permutation cycles.
  const visited = new Uint8Array(def.nCubies);
  const cycles: DiffCycle[] = [];

  for (let c = 0; c < def.nCubies; c++) {
    if (visited[c] || dest[c] === -1 || dest[c] === c) continue;

    const cycle: number[] = [];
    let cur = c;
    let valid = true;
    while (!visited[cur]) {
      visited[cur] = 1;
      cycle.push(cur);
      const next = dest[cur];
      if (next === -1) {
        valid = false;
        break;
      }
      cur = next;
    }

    if (valid && cur === c && cycle.length >= 2) {
      cycles.push({
        cubieIndices: cycle,
        colorCount: def.cubieColorCount[cycle[0]],
        length: cycle.length,
      });
    }
  }

  // Sort cycles deterministically: by colorCount, then length, then first index.
  cycles.sort((a, b) => a.colorCount - b.colorCount || a.length - b.length || a.cubieIndices[0] - b.cubieIndices[0]);
  flips.sort((a, b) => a.colorCount - b.colorCount || a.cubieIndex - b.cubieIndex);

  // 4. Build affected cubies list.
  const affectedCubies: AffectedCubie[] = [];
  for (let c = 0; c < def.nCubies; c++) {
    const stickers = def.cubieToStickers[c];
    const changed = stickers.filter((s) => changedStickerSet.has(s));
    const moved = movedSet.has(c);
    const flipped = flippedSet.has(c);
    if (changed.length > 0 || moved || flipped) {
      affectedCubies.push({
        cubieIndex: c,
        colorCount: stickers.length,
        colors: sortedColors(stickers, after),
        moved,
        flipped,
        changedStickers: changed,
      });
    }
  }

  // 5. Build structured & human-readable summary.
  const cycleGroups = new Map<string, { length: number; colorCount: number; count: number }>();
  for (const cyc of cycles) {
    const key = `${cyc.length}:${cyc.colorCount}`;
    const g = cycleGroups.get(key);
    if (g) g.count++;
    else cycleGroups.set(key, { length: cyc.length, colorCount: cyc.colorCount, count: 1 });
  }

  const flipGroups = new Map<number, number>();
  for (const f of flips) {
    flipGroups.set(f.colorCount, (flipGroups.get(f.colorCount) ?? 0) + 1);
  }

  const summaryParts: DiffSummaryPart[] = [];
  const textParts: string[] = [];

  for (const g of cycleGroups.values()) {
    summaryParts.push({ kind: 'cycle', length: g.length, colorCount: g.colorCount, count: g.count });
    textParts.push(`${g.count}× ${g.length}-cycle (${g.colorCount}-color)`);
  }
  for (const [colorCount, count] of Array.from(flipGroups.entries()).sort((a, b) => a[0] - b[0])) {
    summaryParts.push({ kind: 'flip', colorCount, count });
    textParts.push(`${count}× ${count === 1 ? 'flip' : 'flips'} (${colorCount}-color)`);
  }

  const summary =
    textParts.length > 0
      ? textParts.join(', ')
      : `${affectedCubies.length} affected cubie(s)`;

  return {
    hasChanges: true,
    changedStickerCount: changedStickers.length,
    changedStickers,
    affectedCubies,
    cycles,
    flips,
    ambiguousSignatures,
    summaryParts,
    summary,
  };
}
