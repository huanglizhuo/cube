/**
 * Pure tutorial goal evaluation and mathematically guaranteed drill variant generation.
 *
 * Zero DOM, React, or Three.js dependencies.
 */
import type { Move, PuzzleDef, PuzzleState } from '../engine';
import { applyMoves, invertMoves } from './formulas';
import type { Drill, DrillInstance, StepEvalContext, StepGoal } from './schema';

export function createEmptyStepContext(): StepEvalContext {
  return {
    userTwistsInStep: 0,
    centerCellChanged: false,
    filterUsed: false,
  };
}

/**
 * Returns true when every cubie of the given color count matches its home colors
 * (every sticker on those cubies equals its home face index).
 */
export function isColorCountSolved(
  def: PuzzleDef,
  stickers: ArrayLike<number>,
  colorCount: number,
): boolean {
  const s2f = def.sticker2face;
  let foundAny = false;
  for (let c = 0; c < def.nCubies; c++) {
    const cubieStickers = def.cubieToStickers[c];
    if (cubieStickers.length !== colorCount) continue;
    foundAny = true;
    for (let i = 0; i < cubieStickers.length; i++) {
      const s = cubieStickers[i];
      if (stickers[s] !== s2f[s]) return false;
    }
  }
  return foundAny;
}

/**
 * Evaluates whether a lesson step's goal is satisfied given the current puzzle state
 * and interaction context.
 */
export function evaluateStepGoal(
  goal: StepGoal,
  def: PuzzleDef,
  state: PuzzleState,
  ctx: StepEvalContext,
): boolean {
  switch (goal.type) {
    case 'read':
      return true;
    case 'solved':
      return state.isSolved();
    case 'colorCountSolved':
      return isColorCountSolved(def, state.stickers, goal.colorCount);
    case 'anyTwist':
      return ctx.userTwistsInStep >= 1;
    case 'centerCellChanged':
      return ctx.centerCellChanged === true;
    case 'filterUsed':
      return ctx.filterUsed === true;
  }
}

/** Deterministic PRNG (Mulberry32) so tests and replayable variants are 100% reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function statesEqual(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function buildDefaultConjugatePool(def: PuzzleDef): Move[] {
  const grips = def.getTwistableGrips();
  const out: Move[] = [];
  for (const grip of grips) {
    if (def.isValidTwist(grip, 1)) {
      out.push({ grip, dir: 1, sliceMask: 1 });
      out.push({ grip, dir: -1, sliceMask: 1 });
    }
  }
  return out;
}

/**
 * Generates either the canonical endgame instance (when `seed` is omitted)
 * or a valid randomized conjugate variant:
 *   setup    = S + canonicalSetup + S^-1
 *   solution = S + canonicalSolution + S^-1
 *
 * Mathematically guaranteed solvable because S^-1 * S cancels identically.
 */
export function createDrillInstance(
  drill: Drill,
  def: PuzzleDef,
  seed?: number,
): DrillInstance {
  if (seed === undefined) {
    return {
      drillId: drill.id,
      variantSeed: null,
      isVariant: false,
      conjugateMoves: [],
      setupMoves: drill.canonicalSetup.map((m) => ({ ...m })),
      solutionMoves: drill.canonicalSolution.map((m) => ({ ...m })),
    };
  }

  const rng = mulberry32(seed);
  const rawPool = drill.conjugatePool && drill.conjugatePool.length > 0
    ? drill.conjugatePool
    : buildDefaultConjugatePool(def);
  const pool = rawPool.filter((m) => def.isValidTwist(m.grip, m.sliceMask));

  if (pool.length === 0) {
    return {
      drillId: drill.id,
      variantSeed: seed,
      isVariant: false,
      conjugateMoves: [],
      setupMoves: drill.canonicalSetup.map((m) => ({ ...m })),
      solutionMoves: drill.canonicalSolution.map((m) => ({ ...m })),
    };
  }

  const solved = def.createSolvedState();
  const canonicalState = applyMoves(def, solved, drill.canonicalSetup);

  let chosenConj: Move[] = [];
  let chosenSetup: Move[] = [];
  let chosenSolution: Move[] = [];

  for (let attempt = 0; attempt < 24; attempt++) {
    const length = attempt < 12 ? 1 : 2;
    const conj: Move[] = [];
    for (let i = 0; i < length; i++) {
      const pick = pool[Math.floor(rng() * pool.length)];
      conj.push({ grip: pick.grip, dir: pick.dir, sliceMask: pick.sliceMask });
    }
    const invConj = invertMoves(conj);
    const setupMoves: Move[] = [
      ...conj,
      ...drill.canonicalSetup.map((m) => ({ ...m })),
      ...invConj,
    ];
    const solutionMoves: Move[] = [
      ...conj,
      ...drill.canonicalSolution.map((m) => ({ ...m })),
      ...invConj,
    ];

    const variantState = applyMoves(def, solved, setupMoves);
    const differsFromSolved = !statesEqual(variantState, solved);
    const differsFromCanonical = !statesEqual(variantState, canonicalState);

    if (differsFromSolved) {
      chosenConj = conj;
      chosenSetup = setupMoves;
      chosenSolution = solutionMoves;
      if (differsFromCanonical) break;
    }
  }

  if (chosenSetup.length === 0) {
    return {
      drillId: drill.id,
      variantSeed: seed,
      isVariant: false,
      conjugateMoves: [],
      setupMoves: drill.canonicalSetup.map((m) => ({ ...m })),
      solutionMoves: drill.canonicalSolution.map((m) => ({ ...m })),
    };
  }

  return {
    drillId: drill.id,
    variantSeed: seed,
    isVariant: true,
    conjugateMoves: chosenConj,
    setupMoves: chosenSetup,
    solutionMoves: chosenSolution,
  };
}
