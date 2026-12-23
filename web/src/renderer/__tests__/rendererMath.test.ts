import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeGripTwistMat,
  gramSchmidt4,
  makeRowRotMat4,
  mulMat4,
  mulVec4Mat4,
  NICE_VIEW_MAT4,
  parseMc4d,
  PuzzleDef,
  scaleMat4,
} from '../../engine';
import { computeAutoFrameDistance, computeVisibleBoundingRadius, TARGET_FRAME_FILL } from '../cubeScene';
import { isFaceFacingEye, uploadRowMat4 } from '../cubeShader';
import {
  computeOutwardArcControlPoint,
  computeTwistAnchorAndTangent3D,
  pointInTriangle2D,
  projectPoint4To3,
  resolveDragTwist,
} from '../overlays';
import { COLORBLIND_HYPERCUBE_PALETTE, DEFAULT_HYPERCUBE_PALETTE, resolveFaceColors } from '../palettes';
import * as THREE from 'three';

const PUZZLES_DIR = resolve(__dirname, '../../../../data/puzzles');

function loadPuzzle(file: string): PuzzleDef {
  const buf = readFileSync(resolve(PUZZLES_DIR, file));
  return new PuzzleDef(parseMc4d(buf));
}

describe('renderer 4D projection & culling math', () => {
  it('uploadRowMat4 matches math4d row-vector multiplication v * M == target * v', () => {
    const r0 = makeRowRotMat4(0, 3, 0.73);
    const r1 = makeRowRotMat4(1, 2, -0.41);
    const m = gramSchmidt4(mulMat4(r0, r1));
    const v = [0.3, -0.7, 0.5, 0.2];

    const expected = new Float64Array(4);
    mulVec4Mat4(v, m, expected);

    const mat = uploadRowMat4(new THREE.Matrix4(), m);
    const tv = new THREE.Vector4(v[0], v[1], v[2], v[3]).applyMatrix4(mat);

    expect(tv.x).toBeCloseTo(expected[0], 6);
    expect(tv.y).toBeCloseTo(expected[1], 6);
    expect(tv.z).toBeCloseTo(expected[2], 6);
    expect(tv.w).toBeCloseTo(expected[3], 6);
  });

  it('analytic isFaceFacingEye matches PuzzleDef.computeFrame cull on real puzzles (rest & mid-twist)', () => {
    const files = ['4-3-3_2.mc4d', '4-3-3_3.mc4d', '3-3-3_3.mc4d', '3x4_3.mc4d'];
    const faceShrink = 0.9;
    const stickerShrink = 0.88;
    const eyeW = 2.0;

    // Test at NICE_VIEW and at a tilted 4D view.
    const tilted = gramSchmidt4(
      mulMat4(NICE_VIEW_MAT4, mulMat4(makeRowRotMat4(0, 3, 0.62), makeRowRotMat4(1, 3, -0.35))),
    );

    for (const file of files) {
      const def = loadPuzzle(file);
      const grip = def.getTwistableGrips()[0];
      const order = def.orders[grip];
      const twistMat = computeGripTwistMat(def.data.gripMatsFlat, grip, order, 1, 0.42);
      const sliceMaskArr = def.getGripSliceMask(grip, 1);

      for (const viewMat of [NICE_VIEW_MAT4, tilted]) {
        const rotScale = scaleMat4(viewMat, 1 / def.circumRadius);

        // Rest frame
        const restFrame = def.computeFrame({ viewMat, faceShrink, stickerShrink, eyeW });
        for (let s = 0; s < def.nStickers; s++) {
          const f = def.sticker2face[s];
          const facing = isFaceFacingEye(
            def.data.stickerCenters.subarray(s * 4, s * 4 + 4),
            def.data.faceCenters.subarray(f * 4, f * 4 + 4),
            def.data.faceNormals.subarray(f * 4, f * 4 + 4),
            faceShrink,
            rotScale,
            eyeW,
            null,
          );
          expect(facing, `${file} rest sticker ${s}`).toBe(restFrame.visibleStickers[s] === 1);
        }

        // Mid-twist frame
        const twistFrame = def.computeFrame({
          viewMat,
          faceShrink,
          stickerShrink,
          eyeW,
          grip,
          dir: 1,
          sliceMask: 1,
          frac: 0.42,
        });
        for (let s = 0; s < def.nStickers; s++) {
          const f = def.sticker2face[s];
          const facing = isFaceFacingEye(
            def.data.stickerCenters.subarray(s * 4, s * 4 + 4),
            def.data.faceCenters.subarray(f * 4, f * 4 + 4),
            def.data.faceNormals.subarray(f * 4, f * 4 + 4),
            faceShrink,
            rotScale,
            eyeW,
            sliceMaskArr[s] === 1 ? twistMat : null,
          );
          expect(facing, `${file} twist sticker ${s}`).toBe(twistFrame.visibleStickers[s] === 1);
        }
      }
    }
  });

  it('projectPoint4To3 matches PuzzleDef.computeFrame vertex projection', () => {
    const def = loadPuzzle('4-3-3_3.mc4d');
    const faceShrink = 0.9;
    const stickerShrink = 0.88;
    const eyeW = 2.1;
    const frame = def.computeFrame({
      viewMat: NICE_VIEW_MAT4,
      faceShrink,
      stickerShrink,
      eyeW,
    });

    for (let v = 0; v < def.nVerts; v += 17) {
      const s = def.data.vertSticker[v];
      const f = def.sticker2face[s];
      const v4 = v * 4;
      const s4 = s * 4;
      const f4 = f * 4;
      const p4 = [0, 1, 2, 3].map(
        (j) =>
          (def.data.vertRel[v4 + j] * stickerShrink +
            (def.data.stickerCenters[s4 + j] - def.data.faceCenters[f4 + j])) *
            faceShrink +
          def.data.faceCenters[f4 + j],
      );
      const p3 = projectPoint4To3(p4, def.circumRadius, NICE_VIEW_MAT4, eyeW);
      expect(p3[0]).toBeCloseTo(frame.verts[v * 3], 5);
      expect(p3[1]).toBeCloseTo(frame.verts[v * 3 + 1], 5);
      expect(p3[2]).toBeCloseTo(frame.verts[v * 3 + 2], 5);
    }
  });

  it('computeTwistAnchorAndTangent3D yields valid unit tangent', () => {
    const def = loadPuzzle('4-3-3_3.mc4d');
    const grip = def.getTwistableGrips()[0];
    const params = {
      viewMat: NICE_VIEW_MAT4,
      faceShrink: 0.9,
      stickerShrink: 0.88,
      eyeW: 2.0,
    };

    // Pick a sticker in slice 0 of this grip
    const mask = def.getGripSliceMask(grip, 1);
    const sticker = mask.findIndex((v) => v === 1);
    const polyIndex = def.data.stickerPolyStart[sticker];
    const res = computeTwistAnchorAndTangent3D(def, grip, sticker, polyIndex, params);
    expect(res.valid).toBe(true);
    const len = Math.hypot(res.tangent[0], res.tangent[1], res.tangent[2]);
    expect(len).toBeCloseTo(1, 5);
  });
});

describe('drag-to-twist & overlay helpers', () => {
  it('resolveDragTwist honors cancel / pending / commit thresholds and sign', () => {
    expect(resolveDragTwist({ x: 5, y: 0 }, { x: 1, y: 0 }).status).toBe('cancel');
    expect(resolveDragTwist({ x: 11.9, y: 0 }, { x: 1, y: 0 }).status).toBe('cancel');
    expect(resolveDragTwist({ x: 14, y: 0 }, { x: 1, y: 0 }).status).toBe('pending');

    const pos = resolveDragTwist({ x: 42, y: 0 }, { x: 1, y: 0 });
    expect(pos.status).toBe('preview');
    expect(pos.dir).toBe(1);
    expect(pos.frac).toBeCloseTo(0.5, 4);

    const neg = resolveDragTwist({ x: -100, y: 0 }, { x: 1, y: 0 });
    expect(neg.status).toBe('preview');
    expect(neg.dir).toBe(-1);
    expect(neg.frac).toBe(0.85);
  });

  it('computeOutwardArcControlPoint bows away from origin', () => {
    const from = { x: 0.5, y: 0, z: 0 };
    const to = { x: 0, y: 0.5, z: 0 };
    const ctrl = computeOutwardArcControlPoint(from, to, 0.3);
    const midLen = Math.hypot(0.25, 0.25, 0);
    const ctrlLen = Math.hypot(ctrl.x, ctrl.y, ctrl.z);
    expect(ctrlLen).toBeGreaterThan(midLen);
  });

  it('pointInTriangle2D classifies inside/outside points accurately', () => {
    expect(pointInTriangle2D(0.2, 0.2, 0, 0, 1, 0, 0, 1)).toBe(true);
    expect(pointInTriangle2D(0.8, 0.8, 0, 0, 1, 0, 0, 1)).toBe(false);
    expect(pointInTriangle2D(-0.1, 0.2, 0, 0, 1, 0, 0, 1)).toBe(false);
  });

  it('resolveFaceColors handles default, colorblind, and fallback puzzle palettes', () => {
    const flat8 = new Float32Array(24).fill(0.5);
    const def8 = resolveFaceColors(flat8, 8, 'default');
    const cb8 = resolveFaceColors(flat8, 8, 'colorblind');
    const puz8 = resolveFaceColors(flat8, 8, 'puzzle');
    expect(def8).toHaveLength(8);
    expect(cb8).toHaveLength(8);
    expect(def8[4]).not.toEqual(cb8[4]);
    expect(puz8[0]).toEqual([0.5, 0.5, 0.5]);

    const flat5 = new Float32Array(15).fill(0.25);
    const puz5 = resolveFaceColors(flat5, 5, 'default');
    expect(puz5).toHaveLength(5);
    expect(puz5[0]).toEqual([0.25, 0.25, 0.25]);
  });

  it('DEFAULT_HYPERCUBE_PALETTE matches baked 4-3-3_3.mc4d faceColors within 1e-3', () => {
    const def = loadPuzzle('4-3-3_3.mc4d');
    expect(def.nFaces).toBe(8);
    expect(DEFAULT_HYPERCUBE_PALETTE).toHaveLength(8);
    expect(COLORBLIND_HYPERCUBE_PALETTE).toHaveLength(8);

    for (let f = 0; f < 8; f++) {
      const base = f * 3;
      expect(DEFAULT_HYPERCUBE_PALETTE[f][0]).toBeCloseTo(def.faceColors[base], 3);
      expect(DEFAULT_HYPERCUBE_PALETTE[f][1]).toBeCloseTo(def.faceColors[base + 1], 3);
      expect(DEFAULT_HYPERCUBE_PALETTE[f][2]).toBeCloseTo(def.faceColors[base + 2], 3);
    }

    // Colorblind palette preserves white at face index 6 (highest luminance).
    const lumas = COLORBLIND_HYPERCUBE_PALETTE.map(
      ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b,
    );
    expect(lumas[6]).toBe(Math.max(...lumas));
  });

  it('computeAutoFrameDistance frames the visible bounding sphere at 80% of the narrower dimension', () => {
    const def = loadPuzzle('4-3-3_3.mc4d');
    const frame = def.computeFrame({
      viewMat: NICE_VIEW_MAT4,
      faceShrink: 0.60,
      stickerShrink: 0.65,
      eyeW: 1.50,
    });
    const maxR = computeVisibleBoundingRadius(def, frame);
    expect(maxR).toBeGreaterThan(0.5);

    const fovDeg = 36;
    const fovRad = THREE.MathUtils.degToRad(fovDeg);

    // Landscape: limiting dimension is height
    const dLand = computeAutoFrameDistance(maxR, fovDeg, 1600, 900, TARGET_FRAME_FILL);
    const halfAngleLand = Math.asin(maxR / dLand);
    expect(Math.tan(halfAngleLand) / Math.tan(fovRad * 0.5)).toBeCloseTo(0.80, 5);

    // Portrait: limiting dimension is width
    const w = 600;
    const h = 1000;
    const aspect = w / h;
    const dPort = computeAutoFrameDistance(maxR, fovDeg, w, h, TARGET_FRAME_FILL);
    const limitingHalfFovPort = Math.atan(Math.tan(fovRad * 0.5) * aspect);
    const halfAnglePort = Math.asin(maxR / dPort);
    expect(Math.tan(halfAnglePort) / Math.tan(limitingHalfFovPort)).toBeCloseTo(0.80, 5);
    expect(dPort).toBeGreaterThan(dLand);

    // Empty / invalid radius falls back safely without NaN
    expect(computeAutoFrameDistance(0, fovDeg, 1280, 720)).toBeGreaterThanOrEqual(1.2);
  });

  it('computeAutoFrameDistance accounts for bottom-sheet offset without clipping', () => {
    const def = loadPuzzle('4-3-3_3.mc4d');
    const frame = def.computeFrame({
      viewMat: NICE_VIEW_MAT4,
      faceShrink: 0.60,
      stickerShrink: 0.65,
      eyeW: 1.50,
    });
    const maxR = computeVisibleBoundingRadius(def, frame);
    const fovDeg = 36;
    const fovRad = THREE.MathUtils.degToRad(fovDeg);

    // Tall phone (390x844) with 46% bottom sheet -> effectiveHeight=455.76 > width=390,
    // so horizontal width still binds (never zooms IN past full-screen width fit).
    const dPhoneFull = computeAutoFrameDistance(maxR, fovDeg, 390, 844, TARGET_FRAME_FILL, 0);
    const dPhoneSheet = computeAutoFrameDistance(maxR, fovDeg, 390, 844, TARGET_FRAME_FILL, 844 * 0.46);
    expect(dPhoneSheet).toBeCloseTo(dPhoneFull, 5);

    // Compact / wide mobile screen (430x640) with 46% bottom sheet -> effectiveHeight=345.6 < width=430,
    // so camera pulls back to frame 80% of the reduced upper height.
    const dShortFull = computeAutoFrameDistance(maxR, fovDeg, 430, 640, TARGET_FRAME_FILL, 0);
    const sheetPx = 640 * 0.46;
    const effH = Math.max(200, 640 - sheetPx);
    const dShortSheet = computeAutoFrameDistance(maxR, fovDeg, 430, 640, TARGET_FRAME_FILL, sheetPx);
    expect(dShortSheet).toBeGreaterThan(dShortFull);
    const effVertTan = Math.tan(fovRad * 0.5) * (effH / 640);
    expect(Math.tan(Math.asin(maxR / dShortSheet)) / effVertTan).toBeCloseTo(TARGET_FRAME_FILL, 5);

    // Landscape screen with bottom sheet always increases camera distance.
    const dLandFull = computeAutoFrameDistance(maxR, fovDeg, 1200, 800, TARGET_FRAME_FILL, 0);
    const dLandSheet = computeAutoFrameDistance(maxR, fovDeg, 1200, 800, TARGET_FRAME_FILL, 800 * 0.46);
    expect(dLandSheet).toBeGreaterThan(dLandFull);
  });
});
