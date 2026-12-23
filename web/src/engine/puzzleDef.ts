/**
 * Runtime puzzle definition built from parsed `.mc4d` data.
 * Caches slice membership, twist permutations, cubie mappings, face adjacency,
 * and provides CPU 4D->3D projection matching PipelineUtils.computeFrame.
 *
 * Zero DOM, React, or Three.js dependencies.
 */

import {
  computeGripTwistMat,
  dot4,
  mulVec4Mat4,
  scaleMat4,
  triple3,
  type Mat4,
  type Vec4,
} from './math4d';
import type { Mc4dData } from './mc4dLoader';

export interface Move {
  grip: number;
  dir: number;
  sliceMask: number;
}

export interface ComputeFrameParams {
  viewMat: ArrayLike<number>;
  faceShrink: number;
  stickerShrink: number;
  eyeW: number;
  grip?: number;
  dir?: number;
  sliceMask?: number;
  frac?: number;
}

export interface ProjectedFrame {
  /** Projected 3D coordinates (x, y, z) for every vertex, length = nVerts * 3 */
  verts: Float32Array;
  /** Pre-projection eyeW - w for every vertex, length = nVerts */
  wCoords: Float32Array;
  /** 1 if sticker passes 4D front-cell cull, 0 otherwise, length = nStickers */
  visibleStickers: Uint8Array;
  /** Sorted indices of visible stickers */
  visibleStickerList: number[];
}

export function invertMove(move: Move): Move {
  return { grip: move.grip, dir: -move.dir, sliceMask: move.sliceMask };
}

export class PuzzleDef {
  readonly data: Mc4dData;
  readonly schlafli: string;
  readonly edgeLength: number;
  readonly nFaces: number;
  readonly nStickers: number;
  readonly nVerts: number;
  readonly nGrips: number;
  readonly nCubies: number;
  readonly fullScramble: number;
  readonly circumRadius: number;
  readonly inRadius: number;

  /** Unique raw MergeFind cubie IDs, length = nCubies */
  readonly cubieIds: number[];
  /** Raw cubie ID -> dense cubie index [0..nCubies-1] */
  readonly rawCubieToDense: Map<number, number>;
  /** Dense cubie index -> sticker indices on that cubie */
  readonly cubieToStickers: number[][];
  /** Sticker index -> dense cubie index [0..nCubies-1] */
  readonly stickerToDenseCubie: Int32Array;
  /** Dense cubie index -> number of stickers (colors) */
  readonly cubieColorCount: Int32Array;
  /** Dense cubie index -> sorted home face color indices */
  readonly cubieHomeColors: number[][];
  /** Face index -> sorted adjacent face indices sharing a cubie */
  readonly faceAdjacency: number[][];

  /** Precomputed per-vertex face centers (nVerts * 4) */
  readonly vertFaceCenter: Float32Array;
  /** Precomputed per-vertex (stickerCenter - faceCenter) (nVerts * 4) */
  readonly vertStickerCenterMinusFaceCenter: Float32Array;
  /** Precomputed per-vertex sticker centers (nVerts * 4) */
  readonly vertStickerCenter: Float32Array;

  /** Spatial hash for matching rotated sticker centers back to sticker indices */
  private readonly stickerHashBuckets: Map<string, number[]> = new Map();
  private readonly hashCellSize = 1 / 64;

  /** Lazy cache: face -> Int32Array(nStickers) giving slice index for each sticker */
  private readonly faceSliceCache: Array<Int32Array | null>;
  /** Lazy cache: `${grip}:${dir}` -> Int32Array(nStickers) mapping src -> dst */
  private readonly twistPermCache: Map<string, Int32Array> = new Map();

  constructor(data: Mc4dData) {
    this.data = data;
    this.schlafli = data.schlafli;
    this.edgeLength = data.edgeLength;
    this.nFaces = data.nFaces;
    this.nStickers = data.nStickers;
    this.nVerts = data.nVerts;
    this.nGrips = data.nGrips;
    this.fullScramble = data.fullScramble;
    this.circumRadius = data.circumRadius;
    this.inRadius = data.inRadius;

    // Build dense cubie indexing (raw sticker2cubie uses MergeFind representative IDs).
    const rawCubieToDense = new Map<number, number>();
    const cubieIds: number[] = [];
    const cubieToStickers: number[][] = [];
    const stickerToDenseCubie = new Int32Array(data.nStickers);

    for (let s = 0; s < data.nStickers; s++) {
      const rawId = data.sticker2cubie[s];
      let dense = rawCubieToDense.get(rawId);
      if (dense === undefined) {
        dense = cubieIds.length;
        rawCubieToDense.set(rawId, dense);
        cubieIds.push(rawId);
        cubieToStickers.push([]);
      }
      stickerToDenseCubie[s] = dense;
      cubieToStickers[dense].push(s);
    }

    this.cubieIds = cubieIds;
    this.rawCubieToDense = rawCubieToDense;
    this.cubieToStickers = cubieToStickers;
    this.stickerToDenseCubie = stickerToDenseCubie;
    this.nCubies = cubieIds.length;

    const cubieColorCount = new Int32Array(this.nCubies);
    const cubieHomeColors: number[][] = new Array(this.nCubies);
    const adjSets: Array<Set<number>> = Array.from({ length: data.nFaces }, () => new Set());

    for (let c = 0; c < this.nCubies; c++) {
      const stickers = cubieToStickers[c];
      cubieColorCount[c] = stickers.length;
      const colors = stickers.map((s) => data.sticker2face[s]);
      colors.sort((a, b) => a - b);
      cubieHomeColors[c] = colors;

      for (let i = 0; i < stickers.length; i++) {
        const fi = data.sticker2face[stickers[i]];
        for (let j = i + 1; j < stickers.length; j++) {
          const fj = data.sticker2face[stickers[j]];
          if (fi !== fj) {
            adjSets[fi].add(fj);
            adjSets[fj].add(fi);
          }
        }
      }
    }

    this.cubieColorCount = cubieColorCount;
    this.cubieHomeColors = cubieHomeColors;
    this.faceAdjacency = adjSets.map((set) => Array.from(set).sort((a, b) => a - b));

    // Precompute vertex shrink bases matching PolytopePuzzleDescription.
    const vertFaceCenter = new Float32Array(data.nVerts * 4);
    const vertStickerCenterMinusFaceCenter = new Float32Array(data.nVerts * 4);
    const vertStickerCenter = new Float32Array(data.nVerts * 4);
    for (let v = 0; v < data.nVerts; v++) {
      const s = data.vertSticker[v];
      const f = data.sticker2face[s];
      const v4 = v * 4;
      const f4 = f * 4;
      const s4 = s * 4;
      for (let j = 0; j < 4; j++) {
        const fc = data.faceCenters[f4 + j];
        const sc = data.stickerCenters[s4 + j];
        vertFaceCenter[v4 + j] = fc;
        vertStickerCenter[v4 + j] = sc;
        vertStickerCenterMinusFaceCenter[v4 + j] = sc - fc;
      }
    }
    this.vertFaceCenter = vertFaceCenter;
    this.vertStickerCenterMinusFaceCenter = vertStickerCenterMinusFaceCenter;
    this.vertStickerCenter = vertStickerCenter;

    // Build spatial hash for sticker center lookups during twist permutation construction.
    const invCell = 1 / this.hashCellSize;
    for (let s = 0; s < data.nStickers; s++) {
      const s4 = s * 4;
      const key =
        `${Math.round(data.stickerCenters[s4] * invCell)},` +
        `${Math.round(data.stickerCenters[s4 + 1] * invCell)},` +
        `${Math.round(data.stickerCenters[s4 + 2] * invCell)},` +
        `${Math.round(data.stickerCenters[s4 + 3] * invCell)}`;
      let bucket = this.stickerHashBuckets.get(key);
      if (!bucket) {
        bucket = [];
        this.stickerHashBuckets.set(key, bucket);
      }
      bucket.push(s);
    }

    this.faceSliceCache = new Array(data.nFaces).fill(null);
  }

  get faceCenters(): Float32Array {
    return this.data.faceCenters;
  }

  get faceColors(): Float32Array {
    return this.data.faceColors;
  }

  get sticker2face(): Int32Array {
    return this.data.sticker2face;
  }

  get grip2face(): Int32Array {
    return this.data.grip2face;
  }

  get gripDims(): Int32Array {
    return this.data.gripDims;
  }

  get orders(): Int32Array {
    return this.data.orders;
  }

  createSolvedState(): Int32Array {
    return new Int32Array(this.data.sticker2face);
  }

  getFaceCenter(face: number): Vec4 {
    const f4 = face * 4;
    return [
      this.data.faceCenters[f4],
      this.data.faceCenters[f4 + 1],
      this.data.faceCenters[f4 + 2],
      this.data.faceCenters[f4 + 3],
    ];
  }

  getGripCenter(grip: number): Vec4 {
    const g4 = grip * 4;
    return [
      this.data.gripCenters[g4],
      this.data.gripCenters[g4 + 1],
      this.data.gripCenters[g4 + 2],
      this.data.gripCenters[g4 + 3],
    ];
  }

  getStickerCenter(sticker: number): Vec4 {
    const s4 = sticker * 4;
    return [
      this.data.stickerCenters[s4],
      this.data.stickerCenters[s4 + 1],
      this.data.stickerCenters[s4 + 2],
      this.data.stickerCenters[s4 + 3],
    ];
  }

  getFaceColor(face: number): [number, number, number] {
    const f3 = face * 3;
    return [
      this.data.faceColors[f3],
      this.data.faceColors[f3 + 1],
      this.data.faceColors[f3 + 2],
    ];
  }

  getNumSlicesForFace(face: number): number {
    return this.data.cutStart[face + 1] - this.data.cutStart[face] + 1;
  }

  getNumSlicesForGrip(grip: number): number {
    if (grip < 0 || grip >= this.nGrips) {
      throw new RangeError(`Invalid grip index ${grip} (nGrips=${this.nGrips})`);
    }
    return this.getNumSlicesForFace(this.data.grip2face[grip]);
  }

  /**
   * Returns an Int32Array(nStickers) where entry s is the slice index
   * [0..numSlices-1] of sticker s along the inward normal of `face`.
   */
  getFaceStickerSlices(face: number): Int32Array {
    const cached = this.faceSliceCache[face];
    if (cached) return cached;

    const slices = new Int32Array(this.nStickers);
    const f4 = face * 4;
    const cStart = this.data.cutStart[face];
    const cEnd = this.data.cutStart[face + 1];
    const normals = this.data.faceNormals;
    const offsets = this.data.cutOffsets;
    const centers = this.data.stickerCenters;

    for (let s = 0; s < this.nStickers; s++) {
      const h = dot4(centers, normals, s * 4, f4);
      let slice = 0;
      for (let k = cStart; k < cEnd; k++) {
        if (h > offsets[k]) slice++;
        else break;
      }
      slices[s] = slice;
    }

    this.faceSliceCache[face] = slices;
    return slices;
  }

  getStickerSliceForFace(sticker: number, face: number): number {
    return this.getFaceStickerSlices(face)[sticker];
  }

  /**
   * Returns a Uint8Array(nStickers) marking stickers that belong to `sliceMask`
   * for `grip`. Normalizes sliceMask === 0 to 1, matching MC4D.
   */
  getGripSliceMask(grip: number, sliceMask: number): Uint8Array {
    if (grip < 0 || grip >= this.nGrips) {
      throw new RangeError(`Invalid grip index ${grip} (nGrips=${this.nGrips})`);
    }
    const mask = sliceMask === 0 ? 1 : sliceMask;
    const slices = this.getFaceStickerSlices(this.data.grip2face[grip]);
    const out = new Uint8Array(this.nStickers);
    for (let s = 0; s < this.nStickers; s++) {
      if ((mask & (1 << slices[s])) !== 0) {
        out[s] = 1;
      }
    }
    return out;
  }

  /**
   * Matches PipelineUtils.hasValidTwist.
   */
  isValidTwist(grip: number, sliceMask: number): boolean {
    if (grip < 0 || grip >= this.nGrips) return false;
    const order = this.data.orders[grip];
    if (order < 2) return false;
    const validSlices = this.getNumSlicesForGrip(grip);
    const validBits = (1 << validSlices) - 1;
    return (validBits & sliceMask) !== 0;
  }

  getTwistableGrips(): number[] {
    const out: number[] = [];
    for (let g = 0; g < this.nGrips; g++) {
      if (this.data.orders[g] >= 2) out.push(g);
    }
    return out;
  }

  getGripForPolygon(polyIndex: number): number {
    return this.data.polyGrip[polyIndex];
  }

  getStickerPolys(sticker: number): number[][] {
    const pStart = this.data.stickerPolyStart[sticker];
    const pEnd = this.data.stickerPolyStart[sticker + 1];
    const polys: number[][] = [];
    for (let p = pStart; p < pEnd; p++) {
      const vStart = this.data.polyVertStart[p];
      const vEnd = this.data.polyVertStart[p + 1];
      const verts: number[] = [];
      for (let i = vStart; i < vEnd; i++) {
        verts.push(this.data.polyVerts[i]);
      }
      polys.push(verts);
    }
    return polys;
  }

  private findClosestSticker(point: ArrayLike<number>, tolerance = 1e-4): number {
    const invCell = 1 / this.hashCellSize;
    const bx = Math.round(point[0] * invCell);
    const by = Math.round(point[1] * invCell);
    const bz = Math.round(point[2] * invCell);
    const bw = Math.round(point[3] * invCell);
    const centers = this.data.stickerCenters;

    let bestIdx = -1;
    let bestDistSq = tolerance * tolerance;

    // Fast path: check exact bucket first.
    const exactKey = `${bx},${by},${bz},${bw}`;
    const exactBucket = this.stickerHashBuckets.get(exactKey);
    if (exactBucket) {
      for (let i = 0; i < exactBucket.length; i++) {
        const s = exactBucket[i];
        const s4 = s * 4;
        const d0 = centers[s4] - point[0];
        const d1 = centers[s4 + 1] - point[1];
        const d2 = centers[s4 + 2] - point[2];
        const d3 = centers[s4 + 3] - point[3];
        const distSq = d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestIdx = s;
        }
      }
      if (bestIdx !== -1 && bestDistSq < 1e-10) {
        return bestIdx;
      }
    }

    // Fallback: linear nearest-neighbor scan for points near bucket boundaries.
    for (let s = 0; s < this.nStickers; s++) {
      const s4 = s * 4;
      const d0 = centers[s4] - point[0];
      const d1 = centers[s4 + 1] - point[1];
      const d2 = centers[s4 + 2] - point[2];
      const d3 = centers[s4 + 3] - point[3];
      const distSq = d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestIdx = s;
      }
    }

    if (bestIdx === -1) {
      throw new Error(
        `findClosestSticker failed for point [${point[0]}, ${point[1]}, ${point[2]}, ${point[3]}]`,
      );
    }
    return bestIdx;
  }

  /**
   * Computes (and caches) the full-puzzle sticker destination map `perm[src] = dst`
   * for twisting `grip` in direction `dir`.
   */
  getTwistPermutation(grip: number, dir: number): Int32Array {
    if (grip < 0 || grip >= this.nGrips) {
      throw new RangeError(`Invalid grip index ${grip} (nGrips=${this.nGrips})`);
    }
    const order = this.data.orders[grip];
    if (order < 2) {
      throw new Error(`Grip ${grip} does not rotate (order=${order})`);
    }

    const key = `${grip}:${dir}`;
    const cached = this.twistPermCache.get(key);
    if (cached) return cached;

    const mat = computeGripTwistMat(this.data.gripMatsFlat, grip, order, dir, 1);
    const centers = this.data.stickerCenters;
    const scratch = new Float64Array(4);
    const perm = new Int32Array(this.nStickers);

    for (let s = 0; s < this.nStickers; s++) {
      mulVec4Mat4(centers, mat, scratch, s * 4, 0);
      perm[s] = this.findClosestSticker(scratch);
    }

    this.twistPermCache.set(key, perm);
    return perm;
  }

  /**
   * Applies a twist in-place to `state`, matching PolytopePuzzleDescription.applyTwistToState.
   */
  applyTwistToState(
    state: Int32Array,
    grip: number,
    dir: number,
    sliceMask: number,
  ): void {
    if (state.length !== this.nStickers) {
      throw new RangeError(`State length mismatch: ${state.length} vs ${this.nStickers}`);
    }
    const mask = sliceMask === 0 ? 1 : sliceMask;
    const perm = this.getTwistPermutation(grip, dir);
    const slices = this.getFaceStickerSlices(this.data.grip2face[grip]);
    const next = new Int32Array(state);

    for (let s = 0; s < this.nStickers; s++) {
      if ((mask & (1 << slices[s])) !== 0) {
        next[perm[s]] = state[s];
      }
    }
    state.set(next);
  }

  applyTwistCopy(
    state: ArrayLike<number>,
    grip: number,
    dir: number,
    sliceMask: number,
  ): Int32Array {
    const out = new Int32Array(state);
    this.applyTwistToState(out, grip, dir, sliceMask);
    return out;
  }

  applyMoves(state: ArrayLike<number>, moves: readonly Move[]): Int32Array {
    const out = new Int32Array(state);
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      this.applyTwistToState(out, m.grip, m.dir, m.sliceMask);
    }
    return out;
  }

  /**
   * CPU 4D -> 3D projection and 4D front-cell cull matching
   * PipelineUtils.computeFrame(..., do3dStepsOnly = true).
   */
  computeFrame(params: ComputeFrameParams): ProjectedFrame {
    const {
      viewMat,
      faceShrink,
      stickerShrink,
      eyeW,
      grip = -1,
      dir = 0,
      sliceMask = 0,
      frac = 0,
    } = params;

    const nVerts = this.nVerts;
    const nStickers = this.nStickers;
    const verts3 = new Float32Array(nVerts * 3);
    const wCoords = new Float32Array(nVerts);

    const rotScale: Mat4 = scaleMat4(viewMat, 1 / this.circumRadius);
    const isTwisting = grip !== -1;
    let twistMat: Mat4 | null = null;
    let activeSlices: Int32Array | null = null;
    let activeMask = 0;

    if (isTwisting) {
      if (grip < 0 || grip >= this.nGrips) {
        throw new RangeError(`Invalid grip index ${grip}`);
      }
      const order = this.data.orders[grip];
      if (order === 0) {
        throw new Error(`Grip ${grip} does not rotate`);
      }
      activeMask = sliceMask === 0 ? 1 : sliceMask;
      twistMat = computeGripTwistMat(this.data.gripMatsFlat, grip, order, dir, frac);
      activeSlices = this.getFaceStickerSlices(this.data.grip2face[grip]);
    }

    const vertRel = this.data.vertRel;
    const vertSticker = this.data.vertSticker;
    const vertFaceCenter = this.vertFaceCenter;
    const vertSCmFC = this.vertStickerCenterMinusFaceCenter;
    const tmp = new Float64Array(4);
    const twisted = new Float64Array(4);
    const projected = new Float64Array(4);

    for (let v = 0; v < nVerts; v++) {
      const v4 = v * 4;
      tmp[0] = (vertRel[v4] * stickerShrink + vertSCmFC[v4]) * faceShrink + vertFaceCenter[v4];
      tmp[1] = (vertRel[v4 + 1] * stickerShrink + vertSCmFC[v4 + 1]) * faceShrink + vertFaceCenter[v4 + 1];
      tmp[2] = (vertRel[v4 + 2] * stickerShrink + vertSCmFC[v4 + 2]) * faceShrink + vertFaceCenter[v4 + 2];
      tmp[3] = (vertRel[v4 + 3] * stickerShrink + vertSCmFC[v4 + 3]) * faceShrink + vertFaceCenter[v4 + 3];

      let src = tmp;
      if (twistMat && activeSlices) {
        const s = vertSticker[v];
        if ((activeMask & (1 << activeSlices[s])) !== 0) {
          mulVec4Mat4(tmp, twistMat, twisted, 0, 0);
          src = twisted;
        }
      }

      mulVec4Mat4(src, rotScale, projected, 0, 0);
      const w = eyeW - projected[3];
      const scale = eyeW / w;
      const v3 = v * 3;
      verts3[v3] = projected[0] * scale;
      verts3[v3 + 1] = projected[1] * scale;
      verts3[v3 + 2] = projected[2] * scale;
      wCoords[v] = w;
    }

    // 4D front-cell cull matching PipelineUtils.computeFrame:
    // volume = det([v1 - v0; v2 - v0; v3 - v0]) < 0 => visible.
    const visibleStickers = new Uint8Array(nStickers);
    const visibleStickerList: number[] = [];
    const stickerPolyStart = this.data.stickerPolyStart;
    const polyVertStart = this.data.polyVertStart;
    const polyVerts = this.data.polyVerts;

    for (let s = 0; s < nStickers; s++) {
      const p0 = stickerPolyStart[s];
      const p1 = p0 + 1;
      const p0v = polyVertStart[p0];
      const p1v = polyVertStart[p1];

      const i0 = polyVerts[p0v] * 3;
      const i1 = polyVerts[p0v + 1] * 3;
      const i2 = polyVerts[p0v + 2] * 3;
      const i3 = polyVerts[p1v] * 3;

      const v0x = verts3[i0];
      const v0y = verts3[i0 + 1];
      const v0z = verts3[i0 + 2];

      const volume = triple3(
        verts3[i1] - v0x, verts3[i1 + 1] - v0y, verts3[i1 + 2] - v0z,
        verts3[i2] - v0x, verts3[i2 + 1] - v0y, verts3[i2 + 2] - v0z,
        verts3[i3] - v0x, verts3[i3 + 1] - v0y, verts3[i3 + 2] - v0z,
      );

      if (volume < 0) {
        visibleStickers[s] = 1;
        visibleStickerList.push(s);
      }
    }

    return {
      verts: verts3,
      wCoords,
      visibleStickers,
      visibleStickerList,
    };
  }
}
