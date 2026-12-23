/**
 * Mathematically verified curated 4D formula library for HyperCube4D Web.
 *
 * Every sequence uses real `Move` (`{ grip, dir, sliceMask }`) entries verified
 * against the baked `.mc4d` puzzles via `diffStates(def, solved, after)`.
 *
 * Zero DOM, React, or Three.js dependencies.
 */
import { diffStates, invertMove, PuzzleState, type Move, type PuzzleDef, type StateDiff } from '../engine';

export type FormulaCategory = 'basics' | 'edges_2c' | 'corners_3c' | 'hyper_4c';

export interface FormulaDef {
  id: string;
  category: FormulaCategory;
  targetPuzzle: '4-3-3_2.mc4d' | '4-3-3_3.mc4d';
  puzzleBadge: '2⁴' | '3⁴';
  titleKey: string;
  descKey: string;
  notationHint: string;
  moves: Move[];
  /** Metadata asserted by automated Vitest verification */
  expectedPieceTypes: number[];
  hasCycles: boolean;
  hasFlips: boolean;
  isPure?: boolean;
}

export interface FormulaDiffResult {
  diff: StateDiff;
  beforeState: Int32Array;
  afterState: Int32Array;
  affectedCubieSet: Set<number>;
  /** Sticker mask: 1 = affected cubie sticker, 0 = unaffected (for Diff Focus dimming) */
  diffMask: Uint8Array;
  cycleCounts: Array<{ length: number; colorCount: number; count: number }>;
  flipCount: number;
  flipCountsByColor: Array<{ colorCount: number; count: number }>;
  unchangedCount: number;
  totalCubies: number;
}

export function invertMoves(moves: readonly Move[]): Move[] {
  const out: Move[] = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    out[i] = invertMove(moves[moves.length - 1 - i]);
  }
  return out;
}

function comm(a: readonly Move[], b: readonly Move[]): Move[] {
  return [...a, ...b, ...invertMoves(a), ...invertMoves(b)];
}

function repeat(moves: readonly Move[], times: number): Move[] {
  const out: Move[] = [];
  for (let i = 0; i < times; i++) {
    for (const m of moves) out.push({ ...m });
  }
  return out;
}

export function applyMoves(def: PuzzleDef, start: ArrayLike<number>, moves: readonly Move[]): Int32Array {
  const st = new PuzzleState(def, start);
  for (const m of moves) {
    st.move(m.grip, m.dir, m.sliceMask);
  }
  return st.getStickers();
}

/**
 * Computes the exact before/after diff, affected cubie set, sticker focus mask,
 * and structured summary stats for a formula (or its inverse).
 */
export function computeFormulaDiff(
  def: PuzzleDef,
  moves: readonly Move[],
  isInverse = false,
): FormulaDiffResult {
  const effectiveMoves = isInverse ? invertMoves(moves) : moves;
  const beforeState = def.createSolvedState();
  const afterState = applyMoves(def, beforeState, effectiveMoves);
  const diff = diffStates(def, beforeState, afterState);

  const affectedCubieSet = new Set<number>();
  const diffMask = new Uint8Array(def.nStickers);
  for (const ac of diff.affectedCubies) {
    affectedCubieSet.add(ac.cubieIndex);
    const stickers = def.cubieToStickers[ac.cubieIndex];
    for (let i = 0; i < stickers.length; i++) {
      diffMask[stickers[i]] = 1;
    }
  }

  const cycleCounts = diff.summaryParts
    .filter((p): p is { kind: 'cycle'; length: number; colorCount: number; count: number } => p.kind === 'cycle' && typeof p.length === 'number')
    .map((p) => ({ length: p.length, colorCount: p.colorCount, count: p.count }));

  const flipCountsByColor = diff.summaryParts
    .filter((p) => p.kind === 'flip')
    .map((p) => ({ colorCount: p.colorCount, count: p.count }));

  const flipCount = diff.flips.length;
  const unchangedCount = def.nCubies - affectedCubieSet.size;

  return {
    diff,
    beforeState,
    afterState,
    affectedCubieSet,
    diffMask,
    cycleCounts,
    flipCount,
    flipCountsByColor,
    unchangedCount,
    totalCubies: def.nCubies,
  };
}

// ---- Reusable verified building blocks ----

// Pure 2-color edge 3-cycle on 3^4: [[129s2, 211s2], 12]
const EDGE_3_CYCLE_3X4: Move[] = comm(
  comm([{ grip: 129, dir: 1, sliceMask: 2 }], [{ grip: 211, dir: 1, sliceMask: 2 }]),
  [{ grip: 12, dir: 1, sliceMask: 1 }],
);

// Pure 2× 3-cycle of 2-color edges on 3^4: [[128s2, 155s2], 20]
const EDGE_DOUBLE_3_CYCLE_3X4: Move[] = comm(
  comm([{ grip: 128, dir: 1, sliceMask: 2 }], [{ grip: 155, dir: 1, sliceMask: 2 }]),
  [{ grip: 20, dir: 1, sliceMask: 1 }],
);

// Pure 3-color face-corner 3-cycle on 3^4: [[129s1, 210s2], 22^2]
const CORNER_3_CYCLE_3X4: Move[] = comm(
  comm([{ grip: 129, dir: 1, sliceMask: 1 }], [{ grip: 210, dir: 1, sliceMask: 2 }]),
  [{ grip: 22, dir: 1, sliceMask: 1 }, { grip: 22, dir: 1, sliceMask: 1 }],
);

// Pure 2× in-place twist of 3-color face-corners on 3^4: [CORNER_3_CYCLE_3X4, 37]
const CORNER_2_TWIST_3X4: Move[] = comm(
  CORNER_3_CYCLE_3X4,
  [{ grip: 37, dir: 1, sliceMask: 1 }],
);

// Pure 4-color hyper-corner 3-cycle on 2^4: [[110, 157], 12]
const HYPER_3_CYCLE_2X4: Move[] = comm(
  comm([{ grip: 110, dir: 1, sliceMask: 1 }], [{ grip: 157, dir: 1, sliceMask: 1 }]),
  [{ grip: 12, dir: 1, sliceMask: 1 }],
);

// Pure 2× in-place twist of 4-color hyper-corners on 2^4: [HYPER_3_CYCLE_2X4, 165]
const HYPER_2_TWIST_2X4: Move[] = comm(
  HYPER_3_CYCLE_2X4,
  [{ grip: 165, dir: 1, sliceMask: 1 }],
);

// Pure 4-color hyper-corner 3-cycle on 3^4: (HYPER_3_CYCLE_2X4)^2 cancels the 3c 2-flips
const HYPER_3_CYCLE_3X4: Move[] = repeat(HYPER_3_CYCLE_2X4, 2);

// Pure 2× in-place twist of 4-color hyper-corners on 3^4: (HYPER_2_TWIST_2X4)^2 cancels the 3c 2-flips
const HYPER_2_TWIST_3X4: Move[] = repeat(HYPER_2_TWIST_2X4, 2);

export const FORMULA_CATEGORIES: readonly FormulaCategory[] = [
  'basics',
  'edges_2c',
  'corners_3c',
  'hyper_4c',
];

export const FORMULAS: readonly FormulaDef[] = [
  {
    id: 'basic-commutator',
    category: 'basics',
    targetPuzzle: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    titleKey: 'items.basicCommutator.title',
    descKey: 'items.basicCommutator.desc',
    notationHint: '[R, U]',
    moves: comm(
      [{ grip: 129, dir: 1, sliceMask: 1 }],
      [{ grip: 155, dir: 1, sliceMask: 1 }],
    ),
    expectedPieceTypes: [2, 3, 4],
    hasCycles: true,
    hasFlips: false,
    isPure: false,
  },
  {
    id: 'nested-3c-pair',
    category: 'basics',
    targetPuzzle: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    titleKey: 'items.nested3cPair.title',
    descKey: 'items.nested3cPair.desc',
    notationHint: '[[R, Uᴍ], F]',
    moves: comm(
      comm([{ grip: 128, dir: 1, sliceMask: 1 }], [{ grip: 156, dir: 1, sliceMask: 2 }]),
      [{ grip: 22, dir: 1, sliceMask: 1 }],
    ),
    expectedPieceTypes: [3],
    hasCycles: true,
    hasFlips: false,
    isPure: false,
  },
  {
    id: 'edge-3-cycle',
    category: 'edges_2c',
    targetPuzzle: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    titleKey: 'items.edge3Cycle.title',
    descKey: 'items.edge3Cycle.desc',
    notationHint: '[[Rᴍ, Bᴍ], Iᴇ]',
    moves: EDGE_3_CYCLE_3X4,
    expectedPieceTypes: [2],
    hasCycles: true,
    hasFlips: false,
    isPure: true,
  },
  {
    id: 'edge-double-3-cycle',
    category: 'edges_2c',
    targetPuzzle: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    titleKey: 'items.edgeDouble3Cycle.title',
    descKey: 'items.edgeDouble3Cycle.desc',
    notationHint: '[[Rᴍ, Uᴍ], I]',
    moves: EDGE_DOUBLE_3_CYCLE_3X4,
    expectedPieceTypes: [2],
    hasCycles: true,
    hasFlips: false,
    isPure: false,
  },
  {
    id: 'corner-3-cycle',
    category: 'corners_3c',
    targetPuzzle: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    titleKey: 'items.corner3Cycle.title',
    descKey: 'items.corner3Cycle.desc',
    notationHint: '[[R, Bᴍ], I²]',
    moves: CORNER_3_CYCLE_3X4,
    expectedPieceTypes: [3],
    hasCycles: true,
    hasFlips: false,
    isPure: true,
  },
  {
    id: 'corner-2-twist',
    category: 'corners_3c',
    targetPuzzle: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    titleKey: 'items.corner2Twist.title',
    descKey: 'items.corner2Twist.desc',
    notationHint: '[C₃, Fᴄ]',
    moves: CORNER_2_TWIST_3X4,
    expectedPieceTypes: [3],
    hasCycles: false,
    hasFlips: true,
    isPure: true,
  },
  {
    id: 'hyper-2x4-3-cycle',
    category: 'hyper_4c',
    targetPuzzle: '4-3-3_2.mc4d',
    puzzleBadge: '2⁴',
    titleKey: 'items.hyper2x4Cycle.title',
    descKey: 'items.hyper2x4Cycle.desc',
    notationHint: '[[Rᴄ, U], Iᴇ]',
    moves: HYPER_3_CYCLE_2X4,
    expectedPieceTypes: [4],
    hasCycles: true,
    hasFlips: false,
    isPure: true,
  },
  {
    id: 'hyper-2x4-2-twist',
    category: 'hyper_4c',
    targetPuzzle: '4-3-3_2.mc4d',
    puzzleBadge: '2⁴',
    titleKey: 'items.hyper2x4Twist.title',
    descKey: 'items.hyper2x4Twist.desc',
    notationHint: '[H₃, Wᴄ]',
    moves: HYPER_2_TWIST_2X4,
    expectedPieceTypes: [4],
    hasCycles: false,
    hasFlips: true,
    isPure: true,
  },
  {
    id: 'hyper-3x4-3-cycle',
    category: 'hyper_4c',
    targetPuzzle: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    titleKey: 'items.hyper3x4Cycle.title',
    descKey: 'items.hyper3x4Cycle.desc',
    notationHint: '[[Rᴄ, U], Iᴇ]²',
    moves: HYPER_3_CYCLE_3X4,
    expectedPieceTypes: [4],
    hasCycles: true,
    hasFlips: false,
    isPure: true,
  },
  {
    id: 'hyper-3x4-2-twist',
    category: 'hyper_4c',
    targetPuzzle: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    titleKey: 'items.hyper3x4Twist.title',
    descKey: 'items.hyper3x4Twist.desc',
    notationHint: '[H₃, Wᴄ]²',
    moves: HYPER_2_TWIST_3X4,
    expectedPieceTypes: [4],
    hasCycles: false,
    hasFlips: true,
    isPure: true,
  },
];

export function getFormulaById(id: string): FormulaDef | undefined {
  return FORMULAS.find((f) => f.id === id);
}
