import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseMc4d, PuzzleDef } from '../index';

interface FrameVector {
  grip: number;
  dir: number;
  mask: number;
  frac: number;
  visible: number[];
  verts: number[];
}

interface PuzzleVectorFile {
  puzzle: string;
  moves: Array<[number, number, number]>;
  states: number[][];
  view: number[];
  face_shrink: number;
  sticker_shrink: number;
  eye_w: number;
  rest: FrameVector;
  twist: FrameVector;
}

const PUZZLE_DIR = resolve(__dirname, '../../../../data/puzzles');
const VECTOR_DIR = resolve(__dirname, '../../../../data/vectors');

const VECTOR_STEMS = ['4-3-3_2', '4-3-3_3', '4-3-3_4', '3-3-3_3', '5x4_3'] as const;

function loadPuzzle(stem: string): PuzzleDef {
  const bytes = readFileSync(resolve(PUZZLE_DIR, `${stem}.mc4d`));
  return new PuzzleDef(parseMc4d(bytes));
}

function loadVector(stem: string): PuzzleVectorFile {
  const text = readFileSync(resolve(VECTOR_DIR, `${stem}.json`), 'utf8');
  return JSON.parse(text) as PuzzleVectorFile;
}

function assertFrameMatches(def: PuzzleDef, vec: PuzzleVectorFile, frameVec: FrameVector, label: string): void {
  const frame = def.computeFrame({
    viewMat: vec.view,
    faceShrink: vec.face_shrink,
    stickerShrink: vec.sticker_shrink,
    eyeW: vec.eye_w,
    grip: frameVec.grip,
    dir: frameVec.dir,
    sliceMask: frameVec.mask,
    frac: frameVec.frac,
  });

  // 1. Exact visible sticker set match.
  expect(frame.visibleStickerList, `${label} visible stickers`).toEqual(frameVec.visible);

  // 2. 3D vertex coordinate match within 1e-5 for all vertices of visible stickers.
  let maxErr = 0;
  let worstInfo = '';
  const visibleVerts = new Uint8Array(def.nVerts);
  for (const s of frameVec.visible) {
    const pStart = def.data.stickerPolyStart[s];
    const pEnd = def.data.stickerPolyStart[s + 1];
    for (let p = pStart; p < pEnd; p++) {
      const vStart = def.data.polyVertStart[p];
      const vEnd = def.data.polyVertStart[p + 1];
      for (let i = vStart; i < vEnd; i++) {
        visibleVerts[def.data.polyVerts[i]] = 1;
      }
    }
  }

  for (let v = 0; v < def.nVerts; v++) {
    if (!visibleVerts[v]) continue;
    const base = v * 3;
    for (let axis = 0; axis < 3; axis++) {
      const got = frame.verts[base + axis];
      const expected = frameVec.verts[base + axis];
      const err = Math.abs(got - expected);
      if (err > maxErr) {
        maxErr = err;
        worstInfo = `${label} vert=${v} axis=${axis} got=${got} expected=${expected}`;
      }
    }
  }

  expect(maxErr, `max vertex error exceeded (${worstInfo})`).toBeLessThan(1e-5);
}

describe('Java MagicCube4D reference vector parity', () => {
  for (const stem of VECTOR_STEMS) {
    describe(stem, () => {
      it('matches all 40 twist states identically', () => {
        const def = loadPuzzle(stem);
        const vec = loadVector(stem);
        expect(vec.moves.length).toBe(40);
        expect(vec.states.length).toBe(40);

        const state = def.createSolvedState();
        for (let k = 0; k < vec.moves.length; k++) {
          const [grip, dir, mask] = vec.moves[k];
          def.applyTwistToState(state, grip, dir, mask);
          expect(Array.from(state), `${stem} step ${k}`).toEqual(vec.states[k]);
        }
      });

      it('matches rest frame visibility and 3D vertices within 1e-5', () => {
        const def = loadPuzzle(stem);
        const vec = loadVector(stem);
        assertFrameMatches(def, vec, vec.rest, `${stem}:rest`);
      });

      it('matches partial twist frame visibility and 3D vertices within 1e-5', () => {
        const def = loadPuzzle(stem);
        const vec = loadVector(stem);
        assertFrameMatches(def, vec, vec.twist, `${stem}:twist`);
      });
    });
  }
});
