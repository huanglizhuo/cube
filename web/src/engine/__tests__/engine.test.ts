import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  analyzeCubies,
  computeProgressBreakdown,
  countCubiesByColorCount,
  diffStates,
  dot4,
  findPiecesByColors,
  identity4,
  invertMat4,
  invertMove,
  makeRotationToCenter,
  makeRowRotMat4,
  MAX_CHECKPOINTS,
  mulMat4,
  mulVec4Mat4,
  normalize4,
  parseMc4d,
  PuzzleDef,
  PuzzleState,
  transposeMat4,
} from '../index';

const PUZZLE_DIR = resolve(__dirname, '../../../../data/puzzles');

function loadPuzzle(stem: string): PuzzleDef {
  const bytes = readFileSync(resolve(PUZZLE_DIR, `${stem}.mc4d`));
  return new PuzzleDef(parseMc4d(bytes));
}

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('math4d', () => {
  it('supports multiplication, transpose, and inversion', () => {
    const r1 = makeRowRotMat4(0, 2, 0.7);
    const r2 = makeRowRotMat4(1, 3, -1.1);
    const m = mulMat4(r1, r2);
    const mInv = invertMat4(m);
    const mT = transposeMat4(m);
    const prod = mulMat4(m, mInv);
    const id = identity4();

    for (let i = 0; i < 16; i++) {
      expect(Math.abs(prod[i] - id[i])).toBeLessThan(1e-12);
      expect(Math.abs(mInv[i] - mT[i])).toBeLessThan(1e-12);
    }
  });

  it('makeRotationToCenter aligns arbitrary 4D vector to -W', () => {
    const points = [
      [1, 0, 0, 0],
      [0, 0, 0, 1], // antiparallel case
      [0, 0, 0, -1], // already aligned
      [1, 2, -1, 0.5],
    ];
    for (const p of points) {
      const unit = normalize4(p);
      const rot = makeRotationToCenter(unit);
      const out = new Float64Array(4);
      mulVec4Mat4(unit, rot, out);
      expect(dot4(out, [0, 0, 0, -1])).toBeCloseTo(1, 10);
    }
  });
});

describe('mc4dLoader & PuzzleDef', () => {
  it('loads 2^4 and 3^4 metadata and face adjacency accurately', () => {
    const p2 = loadPuzzle('4-3-3_2');
    expect(p2.schlafli).toBe('{4,3,3}');
    expect(p2.edgeLength).toBe(2);
    expect(p2.nFaces).toBe(8);
    expect(p2.nStickers).toBe(64);
    expect(p2.nCubies).toBe(16);
    for (let f = 0; f < 8; f++) {
      // Each cell of a tesseract touches the 6 non-opposite cells.
      expect(p2.faceAdjacency[f].length).toBe(6);
      expect(p2.faceAdjacency[f]).not.toContain(f);
      expect(p2.faceAdjacency[f]).not.toContain(p2.data.face2OppositeFace[f]);
    }

    const p3 = loadPuzzle('4-3-3_3');
    expect(p3.nStickers).toBe(216);
    expect(p3.nCubies).toBe(80);
    expect(p3.getNumSlicesForFace(0)).toBe(3);
  });

  it('rejects invalid binary magic', () => {
    const bad = new Uint8Array([1, 2, 3, 4, 1, 0, 0, 0]);
    expect(() => parseMc4d(bad)).toThrow(/magic/i);
  });

  it('computes non-empty grip slice masks and inverse moves', () => {
    const p3 = loadPuzzle('4-3-3_3');
    const grip = p3.getTwistableGrips()[0];
    const outerMask = p3.getGripSliceMask(grip, 1);
    const outerCount = outerMask.reduce((acc, v) => acc + v, 0);
    expect(outerCount).toBeGreaterThan(0);
    expect(outerCount).toBeLessThan(p3.nStickers);

    const state = p3.createSolvedState();
    const move = { grip, dir: 1, sliceMask: 1 };
    const after = p3.applyMoves(state, [move, invertMove(move)]);
    expect(Array.from(after)).toEqual(Array.from(state));
  });
});

describe('PuzzleState', () => {
  it('tracks undo, redo, branch truncation, and solved state', () => {
    const p3 = loadPuzzle('4-3-3_3');
    const ps = new PuzzleState(p3);
    const grips = p3.getTwistableGrips();
    const g0 = grips[0];
    const g1 = grips[1];

    expect(ps.isSolved()).toBe(true);
    expect(ps.isIdentitySolved()).toBe(true);
    expect(ps.canUndo()).toBe(false);
    expect(ps.canRedo()).toBe(false);

    expect(ps.move(g0, 1, 1)).toBe(true);
    expect(ps.getMoveCount()).toBe(1);
    expect(ps.isSolved()).toBe(false);

    const afterG0 = ps.getStickers();
    expect(ps.move(g1, -1, 1)).toBe(true);
    expect(ps.getMoveCount()).toBe(2);

    const u1 = ps.undo();
    expect(u1?.kind).toBe('move');
    expect(Array.from(ps.stickers)).toEqual(Array.from(afterG0));
    expect(ps.canRedo()).toBe(true);

    // Branch truncation on new move
    expect(ps.move(g0, 1, 1)).toBe(true);
    expect(ps.canRedo()).toBe(false);
    expect(ps.getMoveCount()).toBe(2);

    // Undo back to solved
    ps.undo();
    ps.undo();
    expect(ps.isSolved()).toBe(true);
    expect(ps.getMoveCount()).toBe(0);
  });

  it('supports graded scrambles (light=3, medium=10, full=fullScramble)', () => {
    const p3 = loadPuzzle('4-3-3_3');
    const ps = new PuzzleState(p3);

    const light = ps.scramble('light', makeSeededRng(42));
    expect(light.length).toBe(3);
    expect(ps.getMoveCount()).toBe(0);
    expect(ps.isSolved()).toBe(false);

    const medium = ps.scramble('medium', makeSeededRng(43));
    expect(medium.length).toBe(10);
    expect(ps.isSolved()).toBe(false);

    const full = ps.scramble('full', makeSeededRng(44));
    expect(full.length).toBe(p3.fullScramble);
    expect(p3.fullScramble).toBeGreaterThan(10);
    expect(ps.isSolved()).toBe(false);
  });

  it('enforces max 5 checkpoints and makes rollback undoable', () => {
    const p3 = loadPuzzle('4-3-3_3');
    const ps = new PuzzleState(p3);
    const g = p3.getTwistableGrips()[0];

    for (let i = 0; i < MAX_CHECKPOINTS; i++) {
      expect(ps.saveCheckpoint(`CP ${i + 1}`)).not.toBeNull();
    }
    expect(ps.getCheckpoints().length).toBe(MAX_CHECKPOINTS);
    expect(ps.saveCheckpoint('Overflow')).toBeNull();

    const cp0 = ps.getCheckpoints()[0];
    ps.move(g, 1, 1);
    const movedState = ps.getStickers();
    expect(ps.isSolved()).toBe(false);

    // Restore checkpoint 0 (solved state)
    expect(ps.restoreCheckpoint(cp0.id)).toBe(true);
    expect(ps.isSolved()).toBe(true);

    // Undo the restore -> back to movedState
    const undone = ps.undo();
    expect(undone).toEqual({ kind: 'restore', checkpointId: cp0.id });
    expect(Array.from(ps.stickers)).toEqual(Array.from(movedState));

    // Redo the restore -> back to solved
    const redone = ps.redo();
    expect(redone).toEqual({ kind: 'restore', checkpointId: cp0.id });
    expect(ps.isSolved()).toBe(true);

    // Delete & serialize/deserialize roundtrip
    expect(ps.deleteCheckpoint(cp0.id)).toBe(true);
    expect(ps.getCheckpoints().length).toBe(MAX_CHECKPOINTS - 1);

    const restored = PuzzleState.deserialize(p3, ps.serialize());
    expect(Array.from(restored.stickers)).toEqual(Array.from(ps.stickers));
    expect(restored.getCheckpoints().length).toBe(MAX_CHECKPOINTS - 1);
  });
});

describe('pieceAnalysis', () => {
  it('classifies cubies correctly on 2^4 and 3^4', () => {
    const p2 = loadPuzzle('4-3-3_2');
    expect(countCubiesByColorCount(p2)).toEqual({ 4: 16 });

    const p3 = loadPuzzle('4-3-3_3');
    expect(countCubiesByColorCount(p3)).toEqual({
      1: 8,
      2: 24,
      3: 32,
      4: 16,
    });
  });

  it('computes progress breakdown accurately for solved and twisted states', () => {
    const p3 = loadPuzzle('4-3-3_3');
    const solved = p3.createSolvedState();
    const solvedBreakdown = computeProgressBreakdown(p3, solved);
    expect(solvedBreakdown.totalCubies).toBe(80);
    expect(solvedBreakdown.solvedCubies).toBe(80);
    expect(solvedBreakdown.percent).toBe(100);

    // Find a face-center grip (order > 2) and twist its outer slice once.
    const faceGrip = Array.from({ length: p3.nGrips }, (_, g) => g).find(
      (g) => p3.gripDims[g] === 2 && p3.orders[g] === 4,
    )!;
    const twisted = p3.applyTwistCopy(solved, faceGrip, 1, 1);
    const twistedBreakdown = computeProgressBreakdown(p3, twisted);
    expect(twistedBreakdown.solvedCubies).toBeLessThan(80);
    const oneColor = twistedBreakdown.byColorCount.find((b) => b.colorCount === 1)!;
    expect(oneColor.solved).toBe(8); // centers stay solved on a face twist
  });

  it('finds pieces by selected colors after scrambling', () => {
    const p3 = loadPuzzle('4-3-3_3');
    const ps = new PuzzleState(p3);
    ps.scramble('medium', makeSeededRng(7));

    const cubies = analyzeCubies(p3, ps.stickers);
    const targetCorner = cubies.find((c) => c.colorCount === 4)!;

    const exactMatches = findPiecesByColors(p3, ps.stickers, targetCorner.currentColors, { exact: true });
    expect(exactMatches.length).toBe(1);
    expect(exactMatches[0].cubieIndex).toBe(targetCorner.cubieIndex);

    const partialMatches = findPiecesByColors(p3, ps.stickers, targetCorner.currentColors.slice(0, 2));
    expect(partialMatches.some((m) => m.cubieIndex === targetCorner.cubieIndex)).toBe(true);
    expect(partialMatches.length).toBeGreaterThan(1);
  });
});

describe('diffEngine', () => {
  it('returns empty diff for identical states', () => {
    const p3 = loadPuzzle('4-3-3_3');
    const solved = p3.createSolvedState();
    const diff = diffStates(p3, solved, solved);
    expect(diff.hasChanges).toBe(false);
    expect(diff.changedStickerCount).toBe(0);
    expect(diff.cycles).toEqual([]);
    expect(diff.flips).toEqual([]);
    expect(diff.summary).toBe('No changes');
  });

  it('extracts affected cubies and cycles for a single outer twist', () => {
    const p3 = loadPuzzle('4-3-3_3');
    const solved = p3.createSolvedState();
    const faceGrip = Array.from({ length: p3.nGrips }, (_, g) => g).find(
      (g) => p3.gripDims[g] === 2 && p3.orders[g] === 4,
    )!;
    const after = p3.applyTwistCopy(solved, faceGrip, 1, 1);
    const diff = diffStates(p3, solved, after);

    expect(diff.hasChanges).toBe(true);
    expect(diff.ambiguousSignatures).toBe(false);
    expect(diff.cycles.length).toBeGreaterThan(0);
    expect(diff.cycles.every((c) => c.length === 4)).toBe(true);
    expect(diff.affectedCubies.length).toBe(
      diff.cycles.reduce((sum, c) => sum + c.length, 0) + diff.flips.length,
    );
  });

  it('detects commutator cycles cleanly on 3^4', () => {
    const p3 = loadPuzzle('4-3-3_3');
    const solved = p3.createSolvedState();

    // Find two order-4 face grips on adjacent faces whose commutator is non-trivial.
    const faceGrips = Array.from({ length: p3.nGrips }, (_, g) => g).filter(
      (g) => p3.gripDims[g] === 2 && p3.orders[g] === 4,
    );
    let after = solved;
    for (let i = 0; i < faceGrips.length && after === solved; i++) {
      const a = { grip: faceGrips[i], dir: 1, sliceMask: 1 };
      const faceA = p3.grip2face[a.grip];
      for (let j = i + 1; j < faceGrips.length; j++) {
        const gB = faceGrips[j];
        const faceB = p3.grip2face[gB];
        if (faceB === faceA || faceB === p3.data.face2OppositeFace[faceA]) continue;
        const b = { grip: gB, dir: 1, sliceMask: 1 };
        const candidate = p3.applyMoves(solved, [a, b, invertMove(a), invertMove(b)]);
        const candDiff = diffStates(p3, solved, candidate);
        if (candDiff.hasChanges && candDiff.cycles.length > 0) {
          after = candidate;
          break;
        }
      }
    }

    const diff = diffStates(p3, solved, after);

    expect(diff.hasChanges).toBe(true);
    expect(diff.ambiguousSignatures).toBe(false);
    expect(diff.cycles.length).toBeGreaterThan(0);
    // Commutator of two single twists is strictly smaller than a full layer twist sum
    expect(diff.changedStickerCount).toBeGreaterThan(0);
    // Summary should be non-empty and structured
    expect(diff.summaryParts.length).toBeGreaterThan(0);
    expect(diff.summary.length).toBeGreaterThan(0);
    // Every cycle cubie belongs to affectedCubies
    const affectedIds = new Set(diff.affectedCubies.map((c) => c.cubieIndex));
    for (const cyc of diff.cycles) {
      for (const cid of cyc.cubieIndices) {
        expect(affectedIds.has(cid)).toBe(true);
      }
    }
  });
});
