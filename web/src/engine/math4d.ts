/**
 * Pure 4D linear algebra helpers matching MagicCube4D's row-vector convention:
 *   v' = v * M
 * where matrices are stored flat in row-major order (length 16, index = r*4 + c).
 *
 * Zero DOM, React, or Three.js dependencies.
 */

export type Mat4 = Float64Array;
export type Vec4 = [number, number, number, number];

export function identity4(out?: Mat4): Mat4 {
  const m = out ?? new Float64Array(16);
  m.fill(0);
  m[0] = 1;
  m[5] = 1;
  m[10] = 1;
  m[15] = 1;
  return m;
}

export function cloneMat4(m: ArrayLike<number>): Mat4 {
  const out = new Float64Array(16);
  for (let i = 0; i < 16; i++) out[i] = m[i];
  return out;
}

export function mat4FromRows(rows: number[][]): Mat4 {
  const out = new Float64Array(16);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      out[r * 4 + c] = rows[r][c];
    }
  }
  return out;
}

export function mulMat4(a: ArrayLike<number>, b: ArrayLike<number>, out?: Mat4): Mat4 {
  const sameRef = out === a || out === b;
  const dst = !out || sameRef ? new Float64Array(16) : out;
  for (let r = 0; r < 4; r++) {
    const r4 = r * 4;
    const a0 = a[r4];
    const a1 = a[r4 + 1];
    const a2 = a[r4 + 2];
    const a3 = a[r4 + 3];
    dst[r4] = a0 * b[0] + a1 * b[4] + a2 * b[8] + a3 * b[12];
    dst[r4 + 1] = a0 * b[1] + a1 * b[5] + a2 * b[9] + a3 * b[13];
    dst[r4 + 2] = a0 * b[2] + a1 * b[6] + a2 * b[10] + a3 * b[14];
    dst[r4 + 3] = a0 * b[3] + a1 * b[7] + a2 * b[11] + a3 * b[15];
  }
  if (sameRef && out) {
    out.set(dst);
    return out;
  }
  return dst;
}

export function transposeMat4(m: ArrayLike<number>, out?: Mat4): Mat4 {
  if (out === m) {
    const tmp = cloneMat4(m);
    return transposeMat4(tmp, out);
  }
  const dst = out ?? new Float64Array(16);
  dst[0] = m[0];
  dst[1] = m[4];
  dst[2] = m[8];
  dst[3] = m[12];
  dst[4] = m[1];
  dst[5] = m[5];
  dst[6] = m[9];
  dst[7] = m[13];
  dst[8] = m[2];
  dst[9] = m[6];
  dst[10] = m[10];
  dst[11] = m[14];
  dst[12] = m[3];
  dst[13] = m[7];
  dst[14] = m[11];
  dst[15] = m[15];
  return dst;
}

export function scaleMat4(m: ArrayLike<number>, s: number, out?: Mat4): Mat4 {
  const dst = out ?? new Float64Array(16);
  for (let i = 0; i < 16; i++) dst[i] = m[i] * s;
  return dst;
}

export function invertMat4(m: ArrayLike<number>, out?: Mat4): Mat4 {
  // General 4x4 Gauss-Jordan elimination with partial pivoting.
  const a = new Float64Array(16);
  const inv = identity4();
  for (let i = 0; i < 16; i++) a[i] = m[i];

  for (let col = 0; col < 4; col++) {
    let pivotRow = col;
    let pivotAbs = Math.abs(a[col * 4 + col]);
    for (let r = col + 1; r < 4; r++) {
      const val = Math.abs(a[r * 4 + col]);
      if (val > pivotAbs) {
        pivotAbs = val;
        pivotRow = r;
      }
    }
    if (pivotAbs < 1e-15) {
      throw new Error('invertMat4: matrix is singular');
    }
    if (pivotRow !== col) {
      for (let c = 0; c < 4; c++) {
        const i1 = col * 4 + c;
        const i2 = pivotRow * 4 + c;
        const t1 = a[i1];
        a[i1] = a[i2];
        a[i2] = t1;
        const t2 = inv[i1];
        inv[i1] = inv[i2];
        inv[i2] = t2;
      }
    }
    const diag = a[col * 4 + col];
    const invDiag = 1 / diag;
    for (let c = 0; c < 4; c++) {
      a[col * 4 + c] *= invDiag;
      inv[col * 4 + c] *= invDiag;
    }
    for (let r = 0; r < 4; r++) {
      if (r === col) continue;
      const factor = a[r * 4 + col];
      if (factor === 0) continue;
      for (let c = 0; c < 4; c++) {
        a[r * 4 + c] -= factor * a[col * 4 + c];
        inv[r * 4 + c] -= factor * inv[col * 4 + c];
      }
    }
  }

  if (out) {
    out.set(inv);
    return out;
  }
  return inv;
}

/**
 * Row-vector multiplication: out = v * m
 */
export function mulVec4Mat4(
  v: ArrayLike<number>,
  m: ArrayLike<number>,
  out: Float64Array | Float32Array | number[],
  vOffset = 0,
  outOffset = 0,
): void {
  const x = v[vOffset];
  const y = v[vOffset + 1];
  const z = v[vOffset + 2];
  const w = v[vOffset + 3];
  out[outOffset] = x * m[0] + y * m[4] + z * m[8] + w * m[12];
  out[outOffset + 1] = x * m[1] + y * m[5] + z * m[9] + w * m[13];
  out[outOffset + 2] = x * m[2] + y * m[6] + z * m[10] + w * m[14];
  out[outOffset + 3] = x * m[3] + y * m[7] + z * m[11] + w * m[15];
}

export function dot4(
  a: ArrayLike<number>,
  b: ArrayLike<number>,
  aOffset = 0,
  bOffset = 0,
): number {
  return (
    a[aOffset] * b[bOffset] +
    a[aOffset + 1] * b[bOffset + 1] +
    a[aOffset + 2] * b[bOffset + 2] +
    a[aOffset + 3] * b[bOffset + 3]
  );
}

export function normSq4(a: ArrayLike<number>, offset = 0): number {
  return dot4(a, a, offset, offset);
}

export function norm4(a: ArrayLike<number>, offset = 0): number {
  return Math.sqrt(normSq4(a, offset));
}

export function normalize4(v: ArrayLike<number>, offset = 0): Vec4 {
  const len = norm4(v, offset);
  if (len === 0) return [0, 0, 0, 0];
  return [
    v[offset] / len,
    v[offset + 1] / len,
    v[offset + 2] / len,
    v[offset + 3] / len,
  ];
}

/**
 * Scalar triple product det([v0; v1; v2]) matching VecMath.vxvxv3.
 */
export function triple3(
  v0x: number, v0y: number, v0z: number,
  v1x: number, v1y: number, v1z: number,
  v2x: number, v2y: number, v2z: number,
): number {
  return (
    v0x * (v1y * v2z - v1z * v2y) +
    v0y * (v1z * v2x - v1x * v2z) +
    v0z * (v1x * v2y - v1y * v2x)
  );
}

/**
 * Row-oriented rotation matrix matching VecMath.makeRowRotMat(4, fromAxis, toAxis, radians).
 * Rotates fromAxis toward toAxis when multiplying a row vector on the left: v' = v * M.
 */
export function makeRowRotMat4(
  fromAxis: number,
  toAxis: number,
  radians: number,
  out?: Mat4,
): Mat4 {
  if (fromAxis === toAxis) {
    throw new Error('makeRowRotMat4: fromAxis must differ from toAxis');
  }
  const m = identity4(out);
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  m[fromAxis * 4 + fromAxis] = c;
  m[fromAxis * 4 + toAxis] = s;
  m[toAxis * 4 + fromAxis] = -s;
  m[toAxis * 4 + toAxis] = c;
  return m;
}

/**
 * Orthonormalizes the rows of a 4x4 matrix via Gram-Schmidt (matches VecMath.gramschmidt).
 */
export function gramSchmidt4(m: ArrayLike<number>, out?: Mat4): Mat4 {
  const dst = out ?? new Float64Array(16);
  for (let i = 0; i < 16; i++) dst[i] = m[i];

  for (let r = 0; r < 4; r++) {
    const r4 = r * 4;
    for (let prev = 0; prev < r; prev++) {
      const p4 = prev * 4;
      const proj = dot4(dst, dst, r4, p4);
      for (let c = 0; c < 4; c++) {
        dst[r4 + c] -= proj * dst[p4 + c];
      }
    }
    const len = norm4(dst, r4);
    if (len > 1e-15) {
      for (let c = 0; c < 4; c++) {
        dst[r4 + c] /= len;
      }
    }
  }
  return dst;
}

/**
 * Computes the 4x4 twist matrix for a grip at fractional progress `frac`:
 *   transpose(U) * makeRowRotMat4(2, 3, dir * (2π / order) * frac) * U
 * matching PolytopePuzzleDescription.getTwistMat exactly.
 */
export function computeGripTwistMat(
  gripMatsFlat: ArrayLike<number>,
  gripIndex: number,
  order: number,
  dir: number,
  frac: number,
  out?: Mat4,
): Mat4 {
  const offset = gripIndex * 16;
  const u = new Float64Array(16);
  const uT = new Float64Array(16);
  for (let i = 0; i < 16; i++) u[i] = gripMatsFlat[offset + i];
  transposeMat4(u, uT);

  const angle = dir * ((2 * Math.PI) / order) * frac;
  const rot = makeRowRotMat4(2, 3, angle);
  const tmp = mulMat4(uT, rot);
  return mulMat4(tmp, u, out);
}

/**
 * Builds the minimal geodesic 4D rotation matrix rotating unit direction `from`
 * toward unit direction `to` by fraction `t` (default 1 = full alignment).
 * Uses row-vector convention: from * M = to (when t = 1).
 */
export function makeRotationFromTo(
  fromVec: ArrayLike<number>,
  toVec: ArrayLike<number>,
  t = 1,
  out?: Mat4,
): Mat4 {
  const u = normalize4(fromVec);
  const v = normalize4(toVec);
  const uNorm = norm4(u);
  const vNorm = norm4(v);
  if (uNorm === 0 || vNorm === 0 || t === 0) {
    return identity4(out);
  }

  let cosTheta = dot4(u, v);
  if (cosTheta > 1) cosTheta = 1;
  if (cosTheta < -1) cosTheta = -1;

  // Same direction -> identity
  if (cosTheta > 1 - 1e-12) {
    return identity4(out);
  }

  // Build orthogonal basis vector w in the rotation plane (from u toward v)
  let w: Vec4;
  if (cosTheta < -1 + 1e-12) {
    // Antiparallel: pick a coordinate axis most orthogonal to u.
    let minAxis = 0;
    let minVal = Math.abs(u[0]);
    for (let i = 1; i < 4; i++) {
      const av = Math.abs(u[i]);
      if (av < minVal) {
        minVal = av;
        minAxis = i;
      }
    }
    const e: Vec4 = [0, 0, 0, 0];
    e[minAxis] = 1;
    const proj = dot4(e, u);
    w = normalize4([
      e[0] - proj * u[0],
      e[1] - proj * u[1],
      e[2] - proj * u[2],
      e[3] - proj * u[3],
    ]);
  } else {
    w = normalize4([
      v[0] - cosTheta * u[0],
      v[1] - cosTheta * u[1],
      v[2] - cosTheta * u[2],
      v[3] - cosTheta * u[3],
    ]);
  }

  const angle = Math.acos(cosTheta) * t;
  const c = Math.cos(angle);
  const s = Math.sin(angle);

  // Planar rotation in span(u, w):
  //   M = I + (cos(a) - 1)*(u^T u + w^T w) + sin(a)*(u^T w - w^T u)
  // Row-vector check:
  //   u * M = u + (c-1)*u + s*w = c*u + s*w
  //   w * M = w + (c-1)*w - s*u = -s*u + c*w
  //   x * M = x for x ⊥ span(u, w)
  const m = identity4(out);
  const cm1 = c - 1;
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      m[r * 4 + col] +=
        cm1 * (u[r] * u[col] + w[r] * w[col]) +
        s * (u[r] * w[col] - w[r] * u[col]);
    }
  }
  return m;
}

/**
 * Computes the minimal 4D rotation that brings `point` to the center (-W) axis.
 */
export function makeRotationToCenter(
  point: ArrayLike<number>,
  t = 1,
  out?: Mat4,
): Mat4 {
  return makeRotationFromTo(point, [0, 0, 0, -1], t, out);
}

/**
 * Default viewing matrix matching MagicCube.NICE_VIEW (orthonormalized).
 */
export const NICE_VIEW_MAT4: Readonly<Mat4> = gramSchmidt4(
  mat4FromRows([
    [0.732, -0.196, 0.653, 0],
    [0.681, 0.187, -0.707, 0],
    [0.016, 0.963, 0.270, 0],
    [0, 0, 0, 1],
  ]),
);
