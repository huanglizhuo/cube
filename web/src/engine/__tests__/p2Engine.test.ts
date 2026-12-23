import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compressToEncodedURIComponent } from 'lz-string';
import { getFormulaById } from '../../tutorial/formulas';
import {
  buildShareUrl,
  computeCoachHint,
  createCustomMacro,
  decodeShareHash,
  encodeShareHash,
  exportMc4dLog,
  getMacroAnchorGrip,
  invertTwistMoves,
  parseMc4d,
  parseMc4dLog,
  PuzzleDef,
  PuzzleState,
  simplifyMoveSequence,
  validateMacroMoves,
  type PuzzleIndexEntry,
  type TwistMove,
} from '../index';

const PUZZLE_DIR = resolve(__dirname, '../../../../data/puzzles');

function loadPuzzle(stem: string): PuzzleDef {
  const bytes = readFileSync(resolve(PUZZLE_DIR, `${stem}.mc4d`));
  return new PuzzleDef(parseMc4d(bytes));
}

function loadIndex(): PuzzleIndexEntry[] {
  const raw = readFileSync(resolve(PUZZLE_DIR, 'index.json'), 'utf-8');
  return JSON.parse(raw) as PuzzleIndexEntry[];
}

function makeSampleMoves(def: PuzzleDef, count: number): TwistMove[] {
  const grips = def.getTwistableGrips();
  const moves: TwistMove[] = [];
  for (let i = 0; i < count; i++) {
    const grip = grips[(i * 7) % grips.length];
    const nSlices = def.getNumSlicesForGrip(grip);
    const sliceIdx = i % Math.min(2, nSlices);
    moves.push({
      grip,
      dir: i % 2 === 0 ? 1 : -1,
      sliceMask: 1 << sliceIdx,
    });
  }
  return moves;
}

describe('macroEngine', () => {
  const p2 = loadPuzzle('4-3-3_2');
  const p3 = loadPuzzle('4-3-3_3');

  it('creates custom macros with trimmed name, normalized sliceMask, and cloned moves', () => {
    const raw: TwistMove[] = [
      { grip: p3.getTwistableGrips()[0], dir: 1, sliceMask: 0 },
      { grip: p3.getTwistableGrips()[1], dir: -1, sliceMask: 2 },
    ];
    const macro = createCustomMacro('  My Comm  ', '4-3-3_3.mc4d', raw);
    raw[0].dir = 99;

    expect(macro.id).toMatch(/^macro-/);
    expect(macro.name).toBe('My Comm');
    expect(macro.puzzleFile).toBe('4-3-3_3.mc4d');
    expect(macro.isBuiltIn).toBe(false);
    expect(typeof macro.createdAt).toBe('number');
    expect(macro.moves[0].sliceMask).toBe(1);
    expect(macro.moves[0].dir).toBe(1);
    expect(macro.moves[1]).toEqual({ grip: p3.getTwistableGrips()[1], dir: -1, sliceMask: 2 });

    const fallback = createCustomMacro('   ', '4-3-3_2.mc4d', []);
    expect(fallback.name).toBe('Macro');
  });

  it('validates macro moves and extracts anchor grip', () => {
    const grips = p3.getTwistableGrips();
    const valid: TwistMove[] = [
      { grip: grips[0], dir: 1, sliceMask: 1 },
      { grip: grips[1], dir: -1, sliceMask: 2 },
    ];
    expect(validateMacroMoves(p3, valid)).toBe(true);
    expect(validateMacroMoves(p3, [])).toBe(true);
    expect(getMacroAnchorGrip(valid)).toBe(grips[0]);
    expect(getMacroAnchorGrip([])).toBeNull();

    // Invalid grip
    expect(validateMacroMoves(p3, [{ grip: -1, dir: 1, sliceMask: 1 }])).toBe(false);
    expect(validateMacroMoves(p3, [{ grip: p3.nGrips, dir: 1, sliceMask: 1 }])).toBe(false);
    // Invalid direction
    expect(validateMacroMoves(p3, [{ grip: grips[0], dir: 0, sliceMask: 1 }])).toBe(false);
    // Invalid sliceMask
    expect(validateMacroMoves(p3, [{ grip: grips[0], dir: 1, sliceMask: 1 << 8 }])).toBe(false);
    expect(validateMacroMoves(p3, [{ grip: grips[0], dir: 1, sliceMask: -1 }])).toBe(false);
  });

  it('simplifies cascading adjacent exact inverses and normalizes masks', () => {
    const [g0, g1, g2] = p3.getTwistableGrips();
    const seq: TwistMove[] = [
      { grip: g0, dir: 1, sliceMask: 1 },
      { grip: g1, dir: 1, sliceMask: 0 },
      { grip: g2, dir: 1, sliceMask: 2 },
      { grip: g2, dir: -1, sliceMask: 2 },
      { grip: g1, dir: -1, sliceMask: 1 },
      { grip: g0, dir: 1, sliceMask: 1 },
      { grip: g0, dir: 0, sliceMask: 1 }, // no-op dropped
    ];
    const simplified = simplifyMoveSequence(p3, seq);
    expect(simplified).toEqual([
      { grip: g0, dir: 1, sliceMask: 1 },
      { grip: g0, dir: 1, sliceMask: 1 },
    ]);
  });

  it('satisfies moves + invertTwistMoves(moves) = identity on 2^4 and 3^4', () => {
    for (const def of [p2, p3]) {
      const moves = makeSampleMoves(def, 12);
      const inv = invertTwistMoves(moves);
      expect(inv.length).toBe(moves.length);
      const solved = def.createSolvedState();
      const roundTripped = def.applyMoves(solved, [...moves, ...inv]);
      expect(Array.from(roundTripped)).toEqual(Array.from(solved));
    }
  });
});

describe('coachEngine', () => {
  const p2 = loadPuzzle('4-3-3_2');
  const p3 = loadPuzzle('4-3-3_3');
  const simplex3 = loadPuzzle('3-3-3_3');

  it('returns solved state when puzzle is solved', () => {
    for (const def of [p2, p3, simplex3]) {
      const hint = computeCoachHint(def, new PuzzleState(def));
      expect(hint.isSolved).toBe(true);
      expect(hint.stage).toBe('solved');
      expect(hint.targetCubieIdx).toBeNull();
      expect(hint.suggestedMove).toBeNull();
      expect(hint.suggestedMoveGain).toBe(0);
    }
  });

  it('finds the exact solving move for 1-move outer-slice scrambles on 2^4 and 3^4', () => {
    for (const def of [p2, p3]) {
      const grips = def.getTwistableGrips();
      const sampleGrips = [grips[0], grips[Math.floor(grips.length / 3)], grips[grips.length - 1]];
      for (const grip of sampleGrips) {
        const ps = new PuzzleState(def);
        expect(ps.move(grip, 1, 1)).toBe(true);
        expect(ps.isSolved()).toBe(false);

        const hint = computeCoachHint(def, ps);
        expect(hint.isSolved).toBe(false);
        expect(hint.suggestedMove).not.toBeNull();
        expect(hint.suggestedMoveGain).toBeGreaterThan(0);
        expect(ps.applyMove(hint.suggestedMove!)).toBe(true);
        expect(ps.isSolved()).toBe(true);
      }
    }
  });

  it('follows stage progression 2c -> 3c -> 4c on 3^4 and recommends matching formulas', () => {
    // Stage 1: pure 2-color edge 3-cycle
    const edgeFormula = getFormulaById('edge-3-cycle')!;
    const psEdge = new PuzzleState(p3);
    for (const m of edgeFormula.moves) psEdge.applyMove(m);
    const edgeHint = computeCoachHint(p3, psEdge);
    expect(edgeHint.stage).toBe('edges_2c');
    expect(edgeHint.targetColorCount).toBe(2);
    expect(edgeHint.targetCubieIdx).not.toBeNull();
    expect(edgeHint.targetColors.length).toBe(2);
    expect(edgeHint.targetCurrentCells.length).toBe(2);
    expect(edgeHint.recommendedFormulaId).toBe('edge-3-cycle');
    expect(edgeHint.stageTotalCount).toBe(24);
    expect(edgeHint.stageSolvedCount).toBe(21);

    // Stage 2: pure 3-color corner 3-cycle (all 2c edges remain solved)
    const cornerCycle = getFormulaById('corner-3-cycle')!;
    const psCornerCycle = new PuzzleState(p3);
    for (const m of cornerCycle.moves) psCornerCycle.applyMove(m);
    const cornerCycleHint = computeCoachHint(p3, psCornerCycle);
    expect(cornerCycleHint.stage).toBe('corners_3c');
    expect(cornerCycleHint.targetColorCount).toBe(3);
    expect(cornerCycleHint.recommendedFormulaId).toBe('corner-3-cycle');
    expect(cornerCycleHint.stageTotalCount).toBe(32);
    expect(cornerCycleHint.stageSolvedCount).toBe(29);

    // Stage 2 (in-place twist): pure 3-color corner 2-twist
    const cornerTwist = getFormulaById('corner-2-twist')!;
    const psCornerTwist = new PuzzleState(p3);
    for (const m of cornerTwist.moves) psCornerTwist.applyMove(m);
    const cornerTwistHint = computeCoachHint(p3, psCornerTwist);
    expect(cornerTwistHint.stage).toBe('corners_3c');
    expect(cornerTwistHint.recommendedFormulaId).toBe('corner-2-twist');
    expect(cornerTwistHint.targetCurrentCells).toEqual(cornerTwistHint.targetColors);

    // Stage 3: pure 4-color hyper-corner 3-cycle on 3^4
    const hyperCycle = getFormulaById('hyper-3x4-3-cycle')!;
    const psHyperCycle = new PuzzleState(p3);
    for (const m of hyperCycle.moves) psHyperCycle.applyMove(m);
    const hyperCycleHint = computeCoachHint(p3, psHyperCycle);
    expect(hyperCycleHint.stage).toBe('hyper_4c');
    expect(hyperCycleHint.targetColorCount).toBe(4);
    expect(hyperCycleHint.recommendedFormulaId).toBe('hyper-3x4-3-cycle');

    // Stage 3 (in-place twist): pure 4-color hyper-corner 2-twist on 2^4
    const hyperTwist2 = getFormulaById('hyper-2x4-2-twist')!;
    const psHyperTwist2 = new PuzzleState(p2);
    for (const m of hyperTwist2.moves) psHyperTwist2.applyMove(m);
    const hyperTwist2Hint = computeCoachHint(p2, psHyperTwist2);
    expect(hyperTwist2Hint.stage).toBe('hyper_4c');
    expect(hyperTwist2Hint.recommendedFormulaId).toBe('hyper-2x4-2-twist');
    expect(hyperTwist2Hint.targetCurrentCells).toEqual(hyperTwist2Hint.targetColors);
  });

  it('handles non-tesseract puzzles with general stage', () => {
    const ps = new PuzzleState(simplex3);
    const g = simplex3.getTwistableGrips()[0];
    ps.move(g, 1, 1);
    const hint = computeCoachHint(simplex3, ps);
    expect(hint.isSolved).toBe(false);
    expect(hint.stage).toBe('general');
    expect(hint.recommendedFormulaId).toBeNull();
    expect(hint.suggestedMove).not.toBeNull();
    ps.applyMove(hint.suggestedMove!);
    expect(ps.isSolved()).toBe(true);
  });
});

describe('logCodec', () => {
  const index = loadIndex();
  const p2 = loadPuzzle('4-3-3_2');
  const p3 = loadPuzzle('4-3-3_3');

  it('round-trips exported logs for 4-3-3_2 and 4-3-3_3', () => {
    for (const [def, file, count, scramble] of [
      [p2, '4-3-3_2.mc4d', 0, undefined],
      [p2, '4-3-3_2.mc4d', 15, 5],
      [p3, '4-3-3_3.mc4d', 25, 10],
    ] as const) {
      const moves = makeSampleMoves(def, count);
      const log = exportMc4dLog(def, moves, scramble);
      expect(log.startsWith(`MagicCube4D 3 0 ${def.schlafli} ${def.edgeLength}\n`)).toBe(true);
      expect(log).toContain('\n*\n');
      expect(log.trimEnd().endsWith('.')).toBe(true);

      const parsed = parseMc4dLog(log, index);
      expect(parsed.ok).toBe(true);
      expect(parsed.puzzleFile).toBe(file);
      expect(parsed.schlafli).toBe(def.schlafli);
      expect(parsed.length).toBe(def.edgeLength);
      expect(parsed.moves).toEqual(moves);
      expect(parsed.scrambleCount).toBe(scramble);
      expect(parsed.warnings).toEqual([]);
    }
  });

  it('parses classic MC4D .log sample with comments, multiline, marks, and trailing dot', () => {
    const sample = [
      '# Leading comment',
      'MagicCube4D   3   0   {4,3,3}   3',
      '# Puzzle comment',
      '*',
      '129,1,1 211,-1,2 12,1,0 m| 37,1,1',
      '# Mid-file comment',
      'm[ 128,1,2 c 155,-1,1 m] 22,1,1.',
      '999,1,1', // after terminator dot; should be ignored
    ].join('\r\n');

    const parsed = parseMc4dLog(sample, index);
    expect(parsed.ok).toBe(true);
    expect(parsed.puzzleFile).toBe('4-3-3_3.mc4d');
    expect(parsed.scrambleCount).toBe(3);
    expect(parsed.moves).toEqual([
      { grip: 129, dir: 1, sliceMask: 1 },
      { grip: 211, dir: -1, sliceMask: 2 },
      { grip: 12, dir: 1, sliceMask: 1 }, // normalized from 0
      { grip: 37, dir: 1, sliceMask: 1 },
      { grip: 128, dir: 1, sliceMask: 2 },
      { grip: 155, dir: -1, sliceMask: 1 },
      { grip: 22, dir: 1, sliceMask: 1 },
    ]);
  });

  it('fails gracefully on empty, malformed header, or unknown puzzle', () => {
    expect(parseMc4dLog('', index).ok).toBe(false);
    expect(parseMc4dLog('NotMC4D 3 0 {4,3,3} 3\n*\n.', index).ok).toBe(false);
    expect(parseMc4dLog('MagicCube4D 3 0\n*\n.', index).ok).toBe(false);

    const unknown = parseMc4dLog('MagicCube4D 3 0 {9,9,9} 11\n*\n1,1,1.', index);
    expect(unknown.ok).toBe(false);
    expect(unknown.schlafli).toBe('{9,9,9}');
    expect(unknown.length).toBe(11);
    expect(unknown.error).toMatch(/unknown|unsupported/i);
  });
});

describe('shareCodec', () => {
  const p3 = loadPuzzle('4-3-3_3');

  it('round-trips 0, 15, and 100 moves with and without scrambleCount', () => {
    for (const [count, scramble] of [
      [0, undefined],
      [15, 5],
      [100, 20],
    ] as const) {
      const moves = makeSampleMoves(p3, count);
      const hash = encodeShareHash('4-3-3_3.mc4d', moves, scramble);
      expect(hash.startsWith('#share=')).toBe(true);

      const decoded = decodeShareHash(hash);
      expect(decoded).not.toBeNull();
      expect(decoded!.puzzleFile).toBe('4-3-3_3.mc4d');
      expect(decoded!.moves).toEqual(moves);
      expect(decoded!.scrambleCount).toBe(scramble);

      // Also works without leading `#`
      expect(decodeShareHash(hash.slice(1))).toEqual(decoded);
    }
  });

  it('builds share URL replacing any existing hash fragment', () => {
    const moves = makeSampleMoves(p3, 6);
    const url = buildShareUrl('https://hypercube4d.example/app?lang=zh#old', '4-3-3_3.mc4d', moves, 3);
    expect(url.startsWith('https://hypercube4d.example/app?lang=zh#share=')).toBe(true);
    expect(url).not.toContain('#old');

    const decoded = decodeShareHash(url);
    expect(decoded).toEqual({
      puzzleFile: '4-3-3_3.mc4d',
      moves,
      scrambleCount: 3,
    });
  });

  it('returns null safely on invalid or corrupted share hashes', () => {
    expect(decodeShareHash('')).toBeNull();
    expect(decodeShareHash('#other=abc')).toBeNull();
    expect(decodeShareHash('#share=')).toBeNull();
    expect(decodeShareHash('#share=!!!garbage!!!')).toBeNull();

    const wrongVersion = `#share=${compressToEncodedURIComponent(JSON.stringify({ v: 2, p: '4-3-3_3', m: [] }))}`;
    expect(decodeShareHash(wrongVersion)).toBeNull();

    const badMoveTuple = `#share=${compressToEncodedURIComponent(JSON.stringify({ v: 1, p: '4-3-3_3', m: [[1, 0, 1]] }))}`;
    expect(decodeShareHash(badMoveTuple)).toBeNull();

    const traversal = `#share=${compressToEncodedURIComponent(JSON.stringify({ v: 1, p: '../secret', m: [] }))}`;
    expect(decodeShareHash(traversal)).toBeNull();
  });
});
