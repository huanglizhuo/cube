import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseMc4d, PuzzleDef } from '../../engine';
import {
  applyMoves,
  computeFormulaDiff,
  FORMULA_CATEGORIES,
  FORMULAS,
  getFormulaById,
  invertMoves,
} from '../formulas';

const PUZZLES_DIR = resolve(process.cwd(), 'public/puzzles');
const defCache = new Map<string, PuzzleDef>();

function loadLocalDef(file: string): PuzzleDef {
  let def = defCache.get(file);
  if (!def) {
    const buf = readFileSync(resolve(PUZZLES_DIR, file));
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    def = new PuzzleDef(parseMc4d(ab));
    defCache.set(file, def);
  }
  return def;
}

describe('curated 4D formula library', () => {
  it('contains at least 6 formulas covering all 4 categories and both 2^4 and 3^4', () => {
    expect(FORMULAS.length).toBeGreaterThanOrEqual(6);

    const categories = new Set(FORMULAS.map((f) => f.category));
    for (const cat of FORMULA_CATEGORIES) {
      expect(categories.has(cat)).toBe(true);
    }

    expect(FORMULAS.some((f) => f.category === 'hyper_4c' && f.targetPuzzle === '4-3-3_2.mc4d')).toBe(true);
    expect(FORMULAS.some((f) => f.category === 'hyper_4c' && f.targetPuzzle === '4-3-3_3.mc4d')).toBe(true);

    // Unique IDs and lookup
    const ids = new Set(FORMULAS.map((f) => f.id));
    expect(ids.size).toBe(FORMULAS.length);
    for (const f of FORMULAS) {
      expect(getFormulaById(f.id)).toBe(f);
    }
  });

  for (const formula of FORMULAS) {
    describe(`formula: ${formula.id} (${formula.puzzleBadge})`, () => {
      it('uses only valid twists on its target .mc4d puzzle', () => {
        const def = loadLocalDef(formula.targetPuzzle);
        expect(formula.moves.length).toBeGreaterThan(0);
        for (const m of formula.moves) {
          expect(def.isValidTwist(m.grip, m.sliceMask)).toBe(true);
          expect(m.dir === 1 || m.dir === -1).toBe(true);
        }
      });

      it('produces a non-empty StateDiff matching its declared piece types, cycles, and flips', () => {
        const def = loadLocalDef(formula.targetPuzzle);
        const result = computeFormulaDiff(def, formula.moves, false);

        expect(result.diff.hasChanges).toBe(true);
        expect(result.affectedCubieSet.size).toBeGreaterThan(0);
        expect(result.unchangedCount).toBe(def.nCubies - result.affectedCubieSet.size);
        expect(result.totalCubies).toBe(def.nCubies);

        const actualTypes = Array.from(
          new Set(result.diff.affectedCubies.map((c) => c.colorCount)),
        ).sort((a, b) => a - b);
        const expectedTypes = [...formula.expectedPieceTypes].sort((a, b) => a - b);
        expect(actualTypes).toEqual(expectedTypes);

        expect(result.diff.cycles.length > 0).toBe(formula.hasCycles);
        expect(result.diff.flips.length > 0).toBe(formula.hasFlips);

        if (formula.isPure) {
          if (formula.hasCycles && !formula.hasFlips) {
            expect(result.diff.cycles.length).toBe(1);
            expect(result.diff.cycles[0].length).toBe(3);
            expect(result.affectedCubieSet.size).toBe(3);
          } else if (formula.hasFlips && !formula.hasCycles) {
            expect(result.diff.flips.length).toBe(2);
            expect(result.affectedCubieSet.size).toBe(2);
          }
        }

        // Diff mask covers exactly the stickers of affected cubies.
        let maskOnes = 0;
        for (let i = 0; i < result.diffMask.length; i++) maskOnes += result.diffMask[i];
        let expectedStickers = 0;
        for (const c of result.affectedCubieSet) expectedStickers += def.cubieToStickers[c].length;
        expect(maskOnes).toBe(expectedStickers);
      });

      it('cancels back to solved when followed by invertMoves(moves)', () => {
        const def = loadLocalDef(formula.targetPuzzle);
        const solved = def.createSolvedState();
        const inv = invertMoves(formula.moves);
        expect(inv.length).toBe(formula.moves.length);

        const roundTrip = applyMoves(def, solved, [...formula.moves, ...inv]);
        expect(Array.from(roundTrip)).toEqual(Array.from(solved));

        const invResult = computeFormulaDiff(def, formula.moves, true);
        expect(invResult.diff.hasChanges).toBe(true);
        expect(invResult.affectedCubieSet.size).toBe(
          computeFormulaDiff(def, formula.moves, false).affectedCubieSet.size,
        );
      });
    });
  }
});
