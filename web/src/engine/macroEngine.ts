/**
 * Visual Macro definitions and pure sequence utilities.
 *
 * Zero DOM, React, Three.js, Zustand, or i18next dependencies.
 */

import { invertMove, type Move, type PuzzleDef } from './puzzleDef';

/** Alias for a single puzzle twist move (`{ grip, dir, sliceMask }`). */
export type TwistMove = Move;

export interface MacroDef {
  id: string;
  name: string;
  puzzleFile: string;
  moves: TwistMove[];
  isBuiltIn: boolean;
  createdAt: number;
  formulaId?: string;
  category?: string;
}

let customMacroSeq = 1;

/**
 * Returns the exact inverse move sequence (reversed order, negated directions).
 */
export function invertTwistMoves(moves: readonly TwistMove[]): TwistMove[] {
  const out: TwistMove[] = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[moves.length - 1 - i];
    const inv = invertMove(m);
    out[i] = {
      grip: inv.grip,
      dir: inv.dir,
      sliceMask: inv.sliceMask === 0 ? 1 : inv.sliceMask,
    };
  }
  return out;
}

/**
 * Checks that every move in `moves` is structurally valid and twistable on `def`.
 */
export function validateMacroMoves(def: PuzzleDef, moves: readonly TwistMove[]): boolean {
  if (!Array.isArray(moves)) return false;
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (!m || typeof m !== 'object') return false;
    if (!Number.isInteger(m.grip) || !Number.isInteger(m.dir) || !Number.isInteger(m.sliceMask)) {
      return false;
    }
    if (m.dir === 0) return false;
    const normalizedMask = m.sliceMask === 0 ? 1 : m.sliceMask;
    if (normalizedMask < 0) return false;
    if (!def.isValidTwist(m.grip, normalizedMask)) return false;
  }
  return true;
}

/**
 * Returns the grip index of the first move in the macro so the UI can highlight
 * a visual anchor sticker, or `null` when the macro is empty.
 */
export function getMacroAnchorGrip(moves: readonly TwistMove[]): number | null {
  if (moves.length === 0) return null;
  return moves[0].grip;
}

/**
 * Simplifies a move sequence by normalizing `sliceMask === 0` to `1`,
 * removing no-op (`dir === 0`) entries, and cancelling adjacent exact inverses
 * (`grip === prev.grip && sliceMask === prev.sliceMask && dir === -prev.dir`).
 */
export function simplifyMoveSequence(_def: PuzzleDef, moves: readonly TwistMove[]): TwistMove[] {
  const stack: TwistMove[] = [];
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (m.dir === 0) continue;
    const sliceMask = m.sliceMask === 0 ? 1 : m.sliceMask;
    const prev = stack[stack.length - 1];
    if (prev && prev.grip === m.grip && prev.sliceMask === sliceMask && m.dir === -prev.dir) {
      stack.pop();
    } else {
      stack.push({ grip: m.grip, dir: m.dir, sliceMask });
    }
  }
  return stack;
}

/**
 * Creates a new custom user macro definition with normalized cloned moves.
 */
export function createCustomMacro(
  name: string,
  puzzleFile: string,
  moves: readonly TwistMove[],
): MacroDef {
  const trimmedName = name.trim() || 'Macro';
  return {
    id: `macro-${Date.now()}-${customMacroSeq++}`,
    name: trimmedName,
    puzzleFile,
    moves: moves.map((m) => ({
      grip: m.grip,
      dir: m.dir,
      sliceMask: m.sliceMask === 0 ? 1 : m.sliceMask,
    })),
    isBuiltIn: false,
    createdAt: Date.now(),
  };
}
