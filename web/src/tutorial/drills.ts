/**
 * Micro-drills (endgame challenges) for both 2^4 and 3^4 puzzles.
 *
 * Each canonical endgame is paired with a mathematically verified solution
 * and supports randomized conjugate variants via `createDrillInstance`.
 */
import type { Move } from '../engine';
import { getFormulaById, invertMoves } from './formulas';
import type { Drill } from './schema';

function requireFormulaMoves(id: string): Move[] {
  const f = getFormulaById(id);
  if (!f) {
    throw new Error(`Missing formula referenced by drill: ${id}`);
  }
  return f.moves.map((m) => ({ ...m }));
}

const WARMUP_2X4_SETUP: Move[] = [
  { grip: 110, dir: 1, sliceMask: 1 },
  { grip: 157, dir: -1, sliceMask: 1 },
];

const HYPER_2X4_CYCLE = requireFormulaMoves('hyper-2x4-3-cycle');
const EDGE_3_CYCLE = requireFormulaMoves('edge-3-cycle');
const CORNER_3_CYCLE = requireFormulaMoves('corner-3-cycle');
const CORNER_2_TWIST = requireFormulaMoves('corner-2-twist');
const HYPER_3X4_CYCLE = requireFormulaMoves('hyper-3x4-3-cycle');

export const DRILLS: readonly Drill[] = [
  {
    id: 'drill-2x4-warmup',
    moduleId: 'm2',
    puzzleFile: '4-3-3_2.mc4d',
    puzzleBadge: '2⁴',
    difficulty: 'warmup',
    titleKey: 'drills.items.warmup2x4.title',
    descKey: 'drills.items.warmup2x4.desc',
    hintKey: 'drills.items.warmup2x4.hint',
    canonicalSetup: WARMUP_2X4_SETUP,
    canonicalSolution: invertMoves(WARMUP_2X4_SETUP),
    parMoves: WARMUP_2X4_SETUP.length,
  },
  {
    id: 'drill-2x4-hyper-cycle',
    moduleId: 'm2',
    puzzleFile: '4-3-3_2.mc4d',
    puzzleBadge: '2⁴',
    difficulty: 'easy',
    titleKey: 'drills.items.hyper2x4Cycle.title',
    descKey: 'drills.items.hyper2x4Cycle.desc',
    hintKey: 'drills.items.hyper2x4Cycle.hint',
    canonicalSetup: invertMoves(HYPER_2X4_CYCLE),
    canonicalSolution: HYPER_2X4_CYCLE,
    linkedFormulaId: 'hyper-2x4-3-cycle',
    parMoves: HYPER_2X4_CYCLE.length,
  },
  {
    id: 'drill-3x4-edge-cycle',
    moduleId: 'm3',
    puzzleFile: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    difficulty: 'medium',
    titleKey: 'drills.items.edge3Cycle.title',
    descKey: 'drills.items.edge3Cycle.desc',
    hintKey: 'drills.items.edge3Cycle.hint',
    canonicalSetup: invertMoves(EDGE_3_CYCLE),
    canonicalSolution: EDGE_3_CYCLE,
    linkedFormulaId: 'edge-3-cycle',
    focusColorCounts: [2],
    parMoves: EDGE_3_CYCLE.length,
  },
  {
    id: 'drill-3x4-corner-cycle',
    moduleId: 'm4',
    puzzleFile: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    difficulty: 'medium',
    titleKey: 'drills.items.corner3Cycle.title',
    descKey: 'drills.items.corner3Cycle.desc',
    hintKey: 'drills.items.corner3Cycle.hint',
    canonicalSetup: invertMoves(CORNER_3_CYCLE),
    canonicalSolution: CORNER_3_CYCLE,
    linkedFormulaId: 'corner-3-cycle',
    focusColorCounts: [3],
    parMoves: CORNER_3_CYCLE.length,
  },
  {
    id: 'drill-3x4-corner-twist',
    moduleId: 'm4',
    puzzleFile: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    difficulty: 'challenge',
    titleKey: 'drills.items.corner2Twist.title',
    descKey: 'drills.items.corner2Twist.desc',
    hintKey: 'drills.items.corner2Twist.hint',
    canonicalSetup: invertMoves(CORNER_2_TWIST),
    canonicalSolution: CORNER_2_TWIST,
    linkedFormulaId: 'corner-2-twist',
    focusColorCounts: [3],
    parMoves: CORNER_2_TWIST.length,
  },
  {
    id: 'drill-3x4-hyper-cycle',
    moduleId: 'm5',
    puzzleFile: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    difficulty: 'challenge',
    titleKey: 'drills.items.hyper3x4Cycle.title',
    descKey: 'drills.items.hyper3x4Cycle.desc',
    hintKey: 'drills.items.hyper3x4Cycle.hint',
    canonicalSetup: invertMoves(HYPER_3X4_CYCLE),
    canonicalSolution: HYPER_3X4_CYCLE,
    linkedFormulaId: 'hyper-3x4-3-cycle',
    focusColorCounts: [4],
    parMoves: HYPER_3X4_CYCLE.length,
  },
];

export function getDrillById(id: string): Drill | undefined {
  return DRILLS.find((d) => d.id === id);
}
