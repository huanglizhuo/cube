/**
 * Heuristic "Next Step" coach engine for 4D puzzles.
 *
 * Identifies the active solving stage (2c -> 3c -> 4c on 3^4, 4c on 2^4,
 * or lowest unsolved color count on other puzzles), picks the best unsolved
 * target cubie slot, recommends a curated formula when applicable, and
 * performs a fast 1-step greedy outer-slice lookahead.
 *
 * Zero DOM, React, Three.js, Zustand, or i18next dependencies.
 */

import type { TwistMove } from './macroEngine';
import type { PuzzleDef } from './puzzleDef';
import type { PuzzleState } from './puzzleState';

export type CoachStage = 'solved' | 'edges_2c' | 'corners_3c' | 'hyper_4c' | 'general';

export interface CoachHint {
  isSolved: boolean;
  stage: CoachStage;
  stageSolvedCount: number;
  stageTotalCount: number;
  targetCubieIdx: number | null;
  /** Home face indices (colors) belonging in the target cubie slot */
  targetColors: number[];
  /** Face indices where the target piece currently sits */
  targetCurrentCells: number[];
  targetColorCount: number;
  recommendedFormulaId: string | null;
  suggestedMove: TwistMove | null;
  suggestedMoveGain: number;
}

const MAX_GRIPS_SCAN = 220;

function sameSortedArrays(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function getSortedCurrentColors(
  def: PuzzleDef,
  stickers: ArrayLike<number>,
  cubieIdx: number,
): number[] {
  const cStickers = def.cubieToStickers[cubieIdx];
  const colors = new Array<number>(cStickers.length);
  for (let i = 0; i < cStickers.length; i++) {
    colors[i] = stickers[cStickers[i]];
  }
  colors.sort((a, b) => a - b);
  return colors;
}

function stageForColorCount(def: PuzzleDef, colorCount: number): CoachStage {
  if (def.schlafli === '{4,3,3}' && def.edgeLength === 3) {
    if (colorCount === 2) return 'edges_2c';
    if (colorCount === 3) return 'corners_3c';
    if (colorCount === 4) return 'hyper_4c';
  }
  if (def.schlafli === '{4,3,3}' && def.edgeLength === 2 && colorCount === 4) {
    return 'hyper_4c';
  }
  return 'general';
}

function recommendFormulaId(
  def: PuzzleDef,
  stage: CoachStage,
  isInPlace: boolean,
): string | null {
  if (def.schlafli === '{4,3,3}' && def.edgeLength === 3) {
    if (stage === 'edges_2c') return 'edge-3-cycle';
    if (stage === 'corners_3c') return isInPlace ? 'corner-2-twist' : 'corner-3-cycle';
    if (stage === 'hyper_4c') return isInPlace ? 'hyper-3x4-2-twist' : 'hyper-3x4-3-cycle';
  }
  if (def.schlafli === '{4,3,3}' && def.edgeLength === 2 && stage === 'hyper_4c') {
    return isInPlace ? 'hyper-2x4-2-twist' : 'hyper-2x4-3-cycle';
  }
  return null;
}

function countSolvedAndAligned(
  def: PuzzleDef,
  stickers: ArrayLike<number>,
  cubieIndices: readonly number[],
): { solved: number; aligned: number } {
  const s2f = def.sticker2face;
  let solved = 0;
  let aligned = 0;
  for (let i = 0; i < cubieIndices.length; i++) {
    const cStickers = def.cubieToStickers[cubieIndices[i]];
    let allMatch = true;
    for (let j = 0; j < cStickers.length; j++) {
      const s = cStickers[j];
      if (stickers[s] === s2f[s]) {
        aligned++;
      } else {
        allMatch = false;
      }
    }
    if (allMatch) solved++;
  }
  return { solved, aligned };
}

function findCurrentCellsForPiece(
  def: PuzzleDef,
  stickers: ArrayLike<number>,
  targetCubieIdx: number,
  targetColors: readonly number[],
  stageCubies: readonly number[],
): number[] {
  // Fast path: piece is already in its home slot (just misoriented).
  if (sameSortedArrays(getSortedCurrentColors(def, stickers, targetCubieIdx), targetColors)) {
    return [...def.cubieHomeColors[targetCubieIdx]];
  }
  for (let i = 0; i < stageCubies.length; i++) {
    const c = stageCubies[i];
    if (c === targetCubieIdx) continue;
    if (sameSortedArrays(getSortedCurrentColors(def, stickers, c), targetColors)) {
      return [...def.cubieHomeColors[c]];
    }
  }
  return [...def.cubieHomeColors[targetCubieIdx]];
}

function getCandidateGrips(
  def: PuzzleDef,
  stickers: ArrayLike<number>,
): number[] {
  const allTwistable = def.getTwistableGrips();
  if (allTwistable.length <= MAX_GRIPS_SCAN) {
    return allTwistable;
  }
  // On large puzzles, prioritize grips on faces that currently have unsolved stickers.
  const activeFaces = new Uint8Array(def.nFaces);
  const s2f = def.sticker2face;
  for (let s = 0; s < def.nStickers; s++) {
    if (stickers[s] !== s2f[s]) {
      activeFaces[s2f[s]] = 1;
    }
  }
  const preferred: number[] = [];
  for (let i = 0; i < allTwistable.length; i++) {
    const g = allTwistable[i];
    if (activeFaces[def.grip2face[g]]) {
      preferred.push(g);
      if (preferred.length >= MAX_GRIPS_SCAN) break;
    }
  }
  return preferred.length > 0 ? preferred : allTwistable.slice(0, MAX_GRIPS_SCAN);
}

/**
 * Computes a heuristic coaching hint for the current puzzle state.
 */
export function computeCoachHint(def: PuzzleDef, state: PuzzleState): CoachHint {
  if (state.isSolved()) {
    return {
      isSolved: true,
      stage: 'solved',
      stageSolvedCount: def.nCubies,
      stageTotalCount: def.nCubies,
      targetCubieIdx: null,
      targetColors: [],
      targetCurrentCells: [],
      targetColorCount: 0,
      recommendedFormulaId: null,
      suggestedMove: null,
      suggestedMoveGain: 0,
    };
  }

  const stickers = state.stickers;
  const s2f = def.sticker2face;

  // Group cubies by color count.
  const byColor = new Map<number, number[]>();
  for (let c = 0; c < def.nCubies; c++) {
    const cc = def.cubieColorCount[c];
    let list = byColor.get(cc);
    if (!list) {
      list = [];
      byColor.set(cc, list);
    }
    list.push(c);
  }

  const isTesseract3 = def.schlafli === '{4,3,3}' && def.edgeLength === 3;
  const isTesseract2 = def.schlafli === '{4,3,3}' && def.edgeLength === 2;

  const stageOrder: number[] = isTesseract3
    ? [2, 3, 4]
    : isTesseract2
      ? [4]
      : Array.from(byColor.keys()).sort((a, b) => a - b);

  // Pick first unsolved stage in order, tracking earlier completed stage cubies.
  let activeColorCount = stageOrder[0] ?? 1;
  let stageCubies: number[] = [];
  let stageSolved = 0;
  let stageAligned = 0;
  const priorCompletedCubies: number[] = [];

  let foundUnsolved = false;
  for (const cc of stageOrder) {
    const cubies = byColor.get(cc);
    if (!cubies || cubies.length === 0) continue;
    const stats = countSolvedAndAligned(def, stickers, cubies);
    if (stats.solved < cubies.length) {
      activeColorCount = cc;
      stageCubies = cubies;
      stageSolved = stats.solved;
      stageAligned = stats.aligned;
      foundUnsolved = true;
      break;
    }
    for (let i = 0; i < cubies.length; i++) {
      priorCompletedCubies.push(cubies[i]);
    }
  }

  // Fallback for e.g. 3^4 when only 1-color centers are unsolved.
  if (!foundUnsolved) {
    for (const [cc, cubies] of Array.from(byColor.entries()).sort((a, b) => a[0] - b[0])) {
      const stats = countSolvedAndAligned(def, stickers, cubies);
      if (stats.solved < cubies.length) {
        activeColorCount = cc;
        stageCubies = cubies;
        stageSolved = stats.solved;
        stageAligned = stats.aligned;
        foundUnsolved = true;
        break;
      }
    }
  }

  if (!foundUnsolved) {
    return {
      isSolved: true,
      stage: 'solved',
      stageSolvedCount: def.nCubies,
      stageTotalCount: def.nCubies,
      targetCubieIdx: null,
      targetColors: [],
      targetCurrentCells: [],
      targetColorCount: 0,
      recommendedFormulaId: null,
      suggestedMove: null,
      suggestedMoveGain: 0,
    };
  }

  const stage = stageForColorCount(def, activeColorCount);

  // Select best unsolved target cubie: prefer in-place misoriented, then most aligned stickers.
  let targetCubieIdx: number | null = null;
  let targetIsInPlace = false;
  let bestTargetScore = -1;

  for (let i = 0; i < stageCubies.length; i++) {
    const c = stageCubies[i];
    const cStickers = def.cubieToStickers[c];
    let aligned = 0;
    for (let j = 0; j < cStickers.length; j++) {
      const s = cStickers[j];
      if (stickers[s] === s2f[s]) aligned++;
    }
    if (aligned === cStickers.length) continue; // Already solved.

    const inPlace = sameSortedArrays(
      getSortedCurrentColors(def, stickers, c),
      def.cubieHomeColors[c],
    );
    const score = (inPlace ? 100 : 0) + aligned;
    if (score > bestTargetScore) {
      bestTargetScore = score;
      targetCubieIdx = c;
      targetIsInPlace = inPlace;
    }
  }

  const targetColors = targetCubieIdx !== null ? [...def.cubieHomeColors[targetCubieIdx]] : [];
  const targetCurrentCells =
    targetCubieIdx !== null
      ? findCurrentCellsForPiece(def, stickers, targetCubieIdx, targetColors, stageCubies)
      : [];
  const formulaId = recommendFormulaId(def, stage, targetIsInPlace);

  // Precompute baseline total solved cubies & aligned stickers for tie-breaking.
  let baseTotalSolved = 0;
  let baseTotalAligned = 0;
  for (let c = 0; c < def.nCubies; c++) {
    const cStickers = def.cubieToStickers[c];
    let ok = true;
    for (let j = 0; j < cStickers.length; j++) {
      const s = cStickers[j];
      if (stickers[s] === s2f[s]) baseTotalAligned++;
      else ok = false;
    }
    if (ok) baseTotalSolved++;
  }

  // Build reusable lookahead state buffer & precompute face outer-slice membership lists.
  const scratch = new Int32Array(stickers);
  const outerSliceStickersByFace: Array<number[] | null> = new Array(def.nFaces).fill(null);

  const stageMask = new Uint8Array(def.nCubies);
  for (let i = 0; i < stageCubies.length; i++) stageMask[stageCubies[i]] = 1;
  const priorMask = new Uint8Array(def.nCubies);
  for (let i = 0; i < priorCompletedCubies.length; i++) priorMask[priorCompletedCubies[i]] = 1;

  const candidateGrips = getCandidateGrips(def, stickers);
  let bestMove: TwistMove | null = null;
  let bestCubieGain = 0;
  let bestStickerGain = 0;
  let bestTotalSolved = baseTotalSolved;
  let bestTotalAligned = baseTotalAligned;

  const savedStickers: number[] = [];

  for (let gi = 0; gi < candidateGrips.length; gi++) {
    const grip = candidateGrips[gi];
    if (!def.isValidTwist(grip, 1)) continue;

    const face = def.grip2face[grip];
    let sliceList = outerSliceStickersByFace[face];
    if (!sliceList) {
      const slices = def.getFaceStickerSlices(face);
      sliceList = [];
      for (let s = 0; s < def.nStickers; s++) {
        if (slices[s] === 0) sliceList.push(s);
      }
      outerSliceStickersByFace[face] = sliceList;
    }

    const dirs = def.orders[grip] === 2 ? [1] : [1, -1];
    for (let di = 0; di < dirs.length; di++) {
      const dir = dirs[di];
      const perm = def.getTwistPermutation(grip, dir);

      // Apply twist into scratch buffer (touching only outer-slice stickers).
      savedStickers.length = sliceList.length;
      for (let k = 0; k < sliceList.length; k++) {
        const src = sliceList[k];
        const dst = perm[src];
        savedStickers[k] = dst;
        scratch[dst] = stickers[src];
      }

      // Check that no earlier completed stage regresses.
      let regressed = false;
      if (priorCompletedCubies.length > 0) {
        for (let k = 0; k < savedStickers.length; k++) {
          const dst = savedStickers[k];
          const cubie = def.stickerToDenseCubie[dst];
          if (priorMask[cubie] && scratch[dst] !== s2f[dst]) {
            regressed = true;
            break;
          }
        }
      }

      if (!regressed) {
        const nextStage = countSolvedAndAligned(def, scratch, stageCubies);
        const cubieGain = nextStage.solved - stageSolved;
        const stickerGain = nextStage.aligned - stageAligned;

        if (cubieGain > 0 || (cubieGain === 0 && stickerGain > 0)) {
          // Compute total solved/aligned only for improving candidates (keeps tie-breaking accurate & fast).
          let totalSolved = 0;
          let totalAligned = 0;
          for (let c = 0; c < def.nCubies; c++) {
            const cStickers = def.cubieToStickers[c];
            let ok = true;
            for (let j = 0; j < cStickers.length; j++) {
              const s = cStickers[j];
              if (scratch[s] === s2f[s]) totalAligned++;
              else ok = false;
            }
            if (ok) totalSolved++;
          }

          const isBetter =
            cubieGain > bestCubieGain ||
            (cubieGain === bestCubieGain &&
              ((bestCubieGain > 0 && totalSolved > bestTotalSolved) ||
                (bestCubieGain > 0 &&
                  totalSolved === bestTotalSolved &&
                  stickerGain > bestStickerGain) ||
                (bestCubieGain === 0 && stickerGain > bestStickerGain) ||
                (stickerGain === bestStickerGain &&
                  totalSolved > bestTotalSolved) ||
                (stickerGain === bestStickerGain &&
                  totalSolved === bestTotalSolved &&
                  totalAligned > bestTotalAligned)));

          if (isBetter) {
            bestCubieGain = cubieGain;
            bestStickerGain = stickerGain;
            bestTotalSolved = totalSolved;
            bestTotalAligned = totalAligned;
            bestMove = { grip, dir, sliceMask: 1 };
          }
        }
      }

      // Restore scratch buffer.
      for (let k = 0; k < savedStickers.length; k++) {
        const dst = savedStickers[k];
        scratch[dst] = stickers[dst];
      }

      // Early exit if we found a move that completely solves the puzzle.
      if (bestTotalSolved === def.nCubies) {
        return {
          isSolved: false,
          stage,
          stageSolvedCount: stageSolved,
          stageTotalCount: stageCubies.length,
          targetCubieIdx,
          targetColors,
          targetCurrentCells,
          targetColorCount: activeColorCount,
          recommendedFormulaId: formulaId,
          suggestedMove: bestMove,
          suggestedMoveGain: bestCubieGain > 0 ? bestCubieGain : bestStickerGain,
        };
      }
    }
  }

  return {
    isSolved: false,
    stage,
    stageSolvedCount: stageSolved,
    stageTotalCount: stageCubies.length,
    targetCubieIdx,
    targetColors,
    targetCurrentCells,
    targetColorCount: activeColorCount,
    recommendedFormulaId: formulaId,
    suggestedMove: bestMove,
    suggestedMoveGain: bestMove ? (bestCubieGain > 0 ? bestCubieGain : bestStickerGain) : 0,
  };
}
