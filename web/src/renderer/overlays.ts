/**
 * 3D visual overlays for HyperCube4D Web:
 * - TwistArrowOverlay: curved 3D directional arc + arrowhead for hover & drag-to-twist preview.
 * - CycleArrowsOverlay: smooth curved 3D tubes/arrows + flip rings driven by `StateDiff`.
 *
 * Also exports pure projection & drag-direction math helpers for unit testing.
 */
import * as THREE from 'three';
import {
  computeGripTwistMat,
  mulVec4Mat4,
  scaleMat4,
  type PuzzleDef,
  type StateDiff,
} from '../engine';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface Vec2Like {
  x: number;
  y: number;
}

export interface ProjectionParams {
  viewMat: ArrayLike<number>;
  faceShrink: number;
  stickerShrink: number;
  eyeW: number;
}

/**
 * Pure helper: projects a 4D point (after optional shrink/twist) into 3D world space,
 * matching `PuzzleDef.computeFrame` and the vertex shader identically.
 */
export function projectPoint4To3(
  point4: ArrayLike<number>,
  circumRadius: number,
  viewMat: ArrayLike<number>,
  eyeW: number,
): [number, number, number] {
  const rotScale = scaleMat4(viewMat, 1 / circumRadius);
  const out = new Float64Array(4);
  mulVec4Mat4(point4, rotScale, out, 0, 0);
  const wDist = Math.max(0.05, eyeW - out[3]);
  const scale = eyeW / wDist;
  return [out[0] * scale, out[1] * scale, out[2] * scale];
}

/**
 * Pure helper: computes a sticker's shrunk 4D center matching the shader & `computeFrame`.
 */
export function getShrunkStickerCenter4(
  def: PuzzleDef,
  stickerIndex: number,
  faceShrink: number,
): [number, number, number, number] {
  const f = def.sticker2face[stickerIndex];
  const f4 = f * 4;
  const s4 = stickerIndex * 4;
  const fc = def.data.faceCenters;
  const sc = def.data.stickerCenters;
  return [
    (sc[s4] - fc[f4]) * faceShrink + fc[f4],
    (sc[s4 + 1] - fc[f4 + 1]) * faceShrink + fc[f4 + 1],
    (sc[s4 + 2] - fc[f4 + 2]) * faceShrink + fc[f4 + 2],
    (sc[s4 + 3] - fc[f4 + 3]) * faceShrink + fc[f4 + 3],
  ];
}

/**
 * Pure helper: computes the projected 3D position and instantaneous +dir twist tangent
 * for a given grip and anchor sticker (falling back to hit polygon center if the sticker
 * sits right on the twist axis).
 */
export function computeTwistAnchorAndTangent3D(
  def: PuzzleDef,
  grip: number,
  stickerIndex: number,
  polyIndex: number,
  params: ProjectionParams,
): { anchor: [number, number, number]; tangent: [number, number, number]; valid: boolean } {
  const order = def.data.orders[grip];
  if (order < 2) {
    return { anchor: [0, 0, 0], tangent: [1, 0, 0], valid: false };
  }

  const f = def.sticker2face[stickerIndex];
  const f4 = f * 4;
  const fc = def.data.faceCenters;
  const base4 = getShrunkStickerCenter4(def, stickerIndex, params.faceShrink);

  const twistMat = computeGripTwistMat(def.data.gripMatsFlat, grip, order, 1, 0.08);
  const rotated4 = new Float64Array(4);
  mulVec4Mat4(base4, twistMat, rotated4, 0, 0);

  let p0 = projectPoint4To3(base4, def.circumRadius, params.viewMat, params.eyeW);
  let p1 = projectPoint4To3(rotated4, def.circumRadius, params.viewMat, params.eyeW);
  let tx = p1[0] - p0[0];
  let ty = p1[1] - p0[1];
  let tz = p1[2] - p0[2];
  let len = Math.hypot(tx, ty, tz);

  // If the sticker center lies on the rotation axis, fall back to the hit polygon centroid.
  if (len < 1e-4 && polyIndex >= 0 && polyIndex < def.data.polyVertStart.length - 1) {
    const vStart = def.data.polyVertStart[polyIndex];
    const vEnd = def.data.polyVertStart[polyIndex + 1];
    const count = vEnd - vStart;
    if (count > 0) {
      let cx = 0;
      let cy = 0;
      let cz = 0;
      let cw = 0;
      const sc = def.data.stickerCenters;
      const s4 = stickerIndex * 4;
      const vr = def.data.vertRel;
      for (let i = vStart; i < vEnd; i++) {
        const vi4 = def.data.polyVerts[i] * 4;
        cx += sc[s4] + vr[vi4] * params.stickerShrink;
        cy += sc[s4 + 1] + vr[vi4 + 1] * params.stickerShrink;
        cz += sc[s4 + 2] + vr[vi4 + 2] * params.stickerShrink;
        cw += sc[s4 + 3] + vr[vi4 + 3] * params.stickerShrink;
      }
      const inv = 1 / count;
      const poly4: [number, number, number, number] = [
        (cx * inv - fc[f4]) * params.faceShrink + fc[f4],
        (cy * inv - fc[f4 + 1]) * params.faceShrink + fc[f4 + 1],
        (cz * inv - fc[f4 + 2]) * params.faceShrink + fc[f4 + 2],
        (cw * inv - fc[f4 + 3]) * params.faceShrink + fc[f4 + 3],
      ];
      const polyRot = new Float64Array(4);
      mulVec4Mat4(poly4, twistMat, polyRot, 0, 0);
      p0 = projectPoint4To3(poly4, def.circumRadius, params.viewMat, params.eyeW);
      p1 = projectPoint4To3(polyRot, def.circumRadius, params.viewMat, params.eyeW);
      tx = p1[0] - p0[0];
      ty = p1[1] - p0[1];
      tz = p1[2] - p0[2];
      len = Math.hypot(tx, ty, tz);
    }
  }

  if (len < 1e-6) {
    return { anchor: p0, tangent: [1, 0, 0], valid: false };
  }
  return {
    anchor: p0,
    tangent: [tx / len, ty / len, tz / len],
    valid: true,
  };
}

/**
 * Pure helper: resolves drag-to-twist direction and preview fraction from a 2D screen drag vector
 * projected onto the 2D screen tangent of the grip's +1 twist direction.
 */
export function resolveDragTwist(
  dragVec: Vec2Like,
  tangent2D: Vec2Like,
  commitThresholdPx = 16,
  cancelThresholdPx = 12,
  fullDragPx = 84,
): {
  status: 'pending' | 'cancel' | 'preview';
  dir: 1 | -1;
  frac: number;
  projectedPx: number;
} {
  const dragDist = Math.hypot(dragVec.x, dragVec.y);
  const tLen = Math.hypot(tangent2D.x, tangent2D.y);
  if (tLen < 1e-6) {
    return { status: 'cancel', dir: 1, frac: 0, projectedPx: 0 };
  }
  const ux = tangent2D.x / tLen;
  const uy = tangent2D.y / tLen;
  const projectedPx = dragVec.x * ux + dragVec.y * uy;
  const dir: 1 | -1 = projectedPx >= 0 ? 1 : -1;

  if (dragDist < cancelThresholdPx) {
    return { status: 'cancel', dir, frac: 0, projectedPx };
  }
  if (dragDist < commitThresholdPx) {
    return {
      status: 'pending',
      dir,
      frac: Math.min(0.2, Math.abs(projectedPx) / fullDragPx),
      projectedPx,
    };
  }
  const frac = Math.max(0.05, Math.min(0.85, Math.abs(projectedPx) / fullDragPx));
  return { status: 'preview', dir, frac, projectedPx };
}

/**
 * Pure helper: computes a smooth curved quadratic bezier control point that bows outward
 * away from the polytope center so cycle arrows stay clearly legible.
 */
export function computeOutwardArcControlPoint(
  from: Vec3Like,
  to: Vec3Like,
  liftFactor = 0.28,
): Vec3Like {
  const mx = (from.x + to.x) * 0.5;
  const my = (from.y + to.y) * 0.5;
  const mz = (from.z + to.z) * 0.5;
  const dist = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  const mLen = Math.hypot(mx, my, mz);
  const lift = Math.max(0.08, dist * liftFactor);

  if (mLen > 1e-4) {
    return {
      x: mx + (mx / mLen) * lift,
      y: my + (my / mLen) * lift,
      z: mz + (mz / mLen) * lift,
    };
  }
  // Midpoint near origin -> lift perpendicular to chord.
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const px = -dy;
  const py = dx;
  const pLen = Math.hypot(px, py);
  if (pLen > 1e-4) {
    return {
      x: mx + (px / pLen) * lift,
      y: my + (py / pLen) * lift,
      z: mz + lift * 0.5,
    };
  }
  return { x: mx, y: my + lift, z: mz + lift * 0.5 };
}

/**
 * Pure helper: computes a cubie's projected 3D centroid from its sticker centers.
 */
export function computeCubieCentroid3D(
  def: PuzzleDef,
  cubieIndex: number,
  params: ProjectionParams,
): [number, number, number] {
  const stickers = def.cubieToStickers[cubieIndex];
  if (!stickers || stickers.length === 0) return [0, 0, 0];

  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (let i = 0; i < stickers.length; i++) {
    const c4 = getShrunkStickerCenter4(def, stickers[i], params.faceShrink);
    const p3 = projectPoint4To3(c4, def.circumRadius, params.viewMat, params.eyeW);
    sx += p3[0];
    sy += p3[1];
    sz += p3[2];
  }
  const inv = 1 / stickers.length;
  return [sx * inv, sy * inv, sz * inv];
}

/**
 * Pure helper: point-in-triangle test in 2D screen coordinates.
 */
export function pointInTriangle2D(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): boolean {
  const v0x = cx - ax;
  const v0y = cy - ay;
  const v1x = bx - ax;
  const v1y = by - ay;
  const v2x = px - ax;
  const v2y = py - ay;

  const dot00 = v0x * v0x + v0y * v0y;
  const dot01 = v0x * v1x + v0y * v1y;
  const dot02 = v0x * v2x + v0y * v2y;
  const dot11 = v1x * v1x + v1y * v1y;
  const dot12 = v1x * v2x + v1y * v2y;

  const denom = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(denom) < 1e-12) return false;
  const inv = 1 / denom;
  const u = (dot11 * dot02 - dot01 * dot12) * inv;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;
  return u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001;
}

/**
 * 3D curved arc + arrowhead previewing a grip's twist direction around the active sticker.
 */
export class TwistArrowOverlay {
  readonly group = new THREE.Group();
  private shaftMesh: THREE.Mesh | null = null;
  private headMesh: THREE.Mesh | null = null;
  private haloMesh: THREE.Mesh | null = null;
  private readonly shaftMat: THREE.MeshBasicMaterial;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly headMat: THREE.MeshBasicMaterial;

  constructor() {
    this.group.renderOrder = 20;
    this.group.visible = false;

    this.shaftMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
      depthWrite: false,
    });
    this.headMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      depthTest: false,
      depthWrite: false,
    });
    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.55,
      depthTest: false,
      depthWrite: false,
    });
  }

  update(
    def: PuzzleDef,
    grip: number,
    stickerIndex: number,
    polyIndex: number,
    params: ProjectionParams,
    options: { dirSign?: 1 | -1; isDragging?: boolean; isDark?: boolean; cameraPos?: THREE.Vector3 } = {},
  ): void {
    const order = def.data.orders[grip];
    if (order < 2 || stickerIndex < 0) {
      this.hide();
      return;
    }

    const dirSign = options.dirSign ?? 1;
    const isDragging = options.isDragging ?? false;
    const isDark = options.isDark ?? true;

    // Sample a smooth 3D arc following the actual 4D twist motion of the sticker.
    const base4 = getShrunkStickerCenter4(def, stickerIndex, params.faceShrink);
    const arcSpan = isDragging ? 0.55 : 0.36;
    const samples = 14;
    const pts: THREE.Vector3[] = [];
    const rot4 = new Float64Array(4);

    // Check if sticker center barely moves (on rotation axis); if so, sample polygon center.
    let source4: [number, number, number, number] = base4;
    const probeMat = computeGripTwistMat(def.data.gripMatsFlat, grip, order, dirSign, 0.15);
    mulVec4Mat4(base4, probeMat, rot4, 0, 0);
    const pStart = projectPoint4To3(base4, def.circumRadius, params.viewMat, params.eyeW);
    const pProbe = projectPoint4To3(rot4, def.circumRadius, params.viewMat, params.eyeW);
    if (Math.hypot(pProbe[0] - pStart[0], pProbe[1] - pStart[1], pProbe[2] - pStart[2]) < 0.01) {
      if (polyIndex >= 0 && polyIndex < def.data.polyVertStart.length - 1) {
        const f = def.sticker2face[stickerIndex];
        const f4 = f * 4;
        const fc = def.data.faceCenters;
        const sc = def.data.stickerCenters;
        const s4 = stickerIndex * 4;
        const vr = def.data.vertRel;
        const vStart = def.data.polyVertStart[polyIndex];
        const vEnd = def.data.polyVertStart[polyIndex + 1];
        const count = vEnd - vStart;
        if (count > 0) {
          let cx = 0;
          let cy = 0;
          let cz = 0;
          let cw = 0;
          for (let i = vStart; i < vEnd; i++) {
            const vi4 = def.data.polyVerts[i] * 4;
            cx += sc[s4] + vr[vi4] * params.stickerShrink;
            cy += sc[s4 + 1] + vr[vi4 + 1] * params.stickerShrink;
            cz += sc[s4 + 2] + vr[vi4 + 2] * params.stickerShrink;
            cw += sc[s4 + 3] + vr[vi4 + 3] * params.stickerShrink;
          }
          const inv = 1 / count;
          source4 = [
            (cx * inv - fc[f4]) * params.faceShrink + fc[f4],
            (cy * inv - fc[f4 + 1]) * params.faceShrink + fc[f4 + 1],
            (cz * inv - fc[f4 + 2]) * params.faceShrink + fc[f4 + 2],
            (cw * inv - fc[f4 + 3]) * params.faceShrink + fc[f4 + 3],
          ];
        }
      }
    }

    // Center the arc visually around the sticker's current position, nudged slightly toward camera.
    const camPos = options.cameraPos;
    for (let i = 0; i <= samples; i++) {
      const frac = (-0.25 + (i / samples)) * arcSpan;
      const mat = computeGripTwistMat(def.data.gripMatsFlat, grip, order, dirSign, frac);
      mulVec4Mat4(source4, mat, rot4, 0, 0);
      const p3 = projectPoint4To3(rot4, def.circumRadius, params.viewMat, params.eyeW);
      const v = new THREE.Vector3(p3[0], p3[1], p3[2]);
      if (camPos) {
        const toward = camPos.clone().sub(v).normalize();
        v.addScaledVector(toward, 0.06);
      }
      pts.push(v);
    }

    const totalLen = pts[0].distanceTo(pts[pts.length - 1]);
    if (totalLen < 0.008) {
      this.hide();
      return;
    }

    this.clearMeshes();

    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeRadius = isDragging ? 0.019 : 0.013;
    const headRadius = isDragging ? 0.046 : 0.035;
    const headHeight = isDragging ? 0.098 : 0.078;

    const accentColor = isDragging ? 0x38bdf8 : isDark ? 0xfef08a : 0x0284c7;
    const haloColor = isDark ? 0x020617 : 0xf8fafc;

    this.shaftMat.color.setHex(accentColor);
    this.headMat.color.setHex(accentColor);
    this.haloMat.color.setHex(haloColor);
    this.shaftMat.opacity = isDragging ? 1.0 : 0.94;
    this.headMat.opacity = isDragging ? 1.0 : 0.96;
    this.haloMat.opacity = isDragging ? 0.72 : 0.58;

    const haloGeo = new THREE.TubeGeometry(curve, 20, tubeRadius * 1.65, 8, false);
    const shaftGeo = new THREE.TubeGeometry(curve, 20, tubeRadius, 8, false);
    const headGeo = new THREE.ConeGeometry(headRadius, headHeight, 12);

    const endPt = curve.getPoint(1);
    const endTan = curve.getTangent(1).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), endTan);

    this.haloMesh = new THREE.Mesh(haloGeo, this.haloMat);
    this.shaftMesh = new THREE.Mesh(shaftGeo, this.shaftMat);
    this.headMesh = new THREE.Mesh(headGeo, this.headMat);
    this.headMesh.position.copy(endPt).addScaledVector(endTan, headHeight * 0.25);
    this.headMesh.quaternion.copy(quat);

    this.haloMesh.renderOrder = 20;
    this.shaftMesh.renderOrder = 21;
    this.headMesh.renderOrder = 22;

    this.group.add(this.haloMesh, this.shaftMesh, this.headMesh);
    this.group.visible = true;
  }

  hide(): void {
    this.group.visible = false;
  }

  private clearMeshes(): void {
    if (this.haloMesh) {
      this.haloMesh.geometry.dispose();
      this.group.remove(this.haloMesh);
      this.haloMesh = null;
    }
    if (this.shaftMesh) {
      this.shaftMesh.geometry.dispose();
      this.group.remove(this.shaftMesh);
      this.shaftMesh = null;
    }
    if (this.headMesh) {
      this.headMesh.geometry.dispose();
      this.group.remove(this.headMesh);
      this.headMesh = null;
    }
  }

  dispose(): void {
    this.clearMeshes();
    this.shaftMat.dispose();
    this.headMat.dispose();
    this.haloMat.dispose();
  }
}

const CYCLE_COLORS = [0x22d3ee, 0xfbbf24, 0xf472b6, 0x4ade80, 0xa78bfa, 0xfb923c];

/**
 * Renders smooth curved 3D tubes/arrows connecting cubies in permutation cycles
 * plus torus flip rings for in-place orientation changes, driven by `StateDiff`.
 */
export class CycleArrowsOverlay {
  readonly group = new THREE.Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.group.renderOrder = 15;
  }

  update(def: PuzzleDef, diff: StateDiff | null, params: ProjectionParams): void {
    this.clear();
    if (!diff || !diff.hasChanges) return;

    // Draw cycle arrows (from -> to around each cycle).
    diff.cycles.forEach((cycle, cycIdx) => {
      const color = CYCLE_COLORS[cycIdx % CYCLE_COLORS.length];
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.92,
        depthTest: false,
        depthWrite: false,
      });
      this.disposables.push(mat);

      const n = cycle.cubieIndices.length;
      for (let i = 0; i < n; i++) {
        const fromCubie = cycle.cubieIndices[i];
        const toCubie = cycle.cubieIndices[(i + 1) % n];
        const fromArr = computeCubieCentroid3D(def, fromCubie, params);
        const toArr = computeCubieCentroid3D(def, toCubie, params);

        const from = new THREE.Vector3(fromArr[0], fromArr[1], fromArr[2]);
        const to = new THREE.Vector3(toArr[0], toArr[1], toArr[2]);
        const dist = from.distanceTo(to);
        if (dist < 1e-4) continue;

        const ctrlArr = computeOutwardArcControlPoint(from, to, 0.30);
        const ctrl = new THREE.Vector3(ctrlArr.x, ctrlArr.y, ctrlArr.z);
        const curve = new THREE.QuadraticBezierCurve3(from, ctrl, to);

        // Trim slightly at destination so cone tip meets the cubie cleanly.
        const tubeGeo = new THREE.TubeGeometry(curve, 20, 0.012, 8, false);
        const headGeo = new THREE.ConeGeometry(0.032, 0.072, 10);
        this.disposables.push(tubeGeo, headGeo);

        const tube = new THREE.Mesh(tubeGeo, mat);
        tube.renderOrder = 15;

        const endPos = curve.getPoint(0.92);
        const endTan = curve.getTangent(0.92).normalize();
        const head = new THREE.Mesh(headGeo, mat);
        head.position.copy(endPos);
        head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), endTan);
        head.renderOrder = 16;

        this.group.add(tube, head);
      }
    });

    // Draw flip rings for in-place orientation changes.
    diff.flips.forEach((flip) => {
      const centerArr = computeCubieCentroid3D(def, flip.cubieIndex, params);
      const center = new THREE.Vector3(centerArr[0], centerArr[1], centerArr[2]);

      const mat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.94,
        depthTest: false,
        depthWrite: false,
      });
      this.disposables.push(mat);

      const ringGeo = new THREE.TorusGeometry(0.085, 0.012, 10, 28, Math.PI * 1.65);
      const headGeo = new THREE.ConeGeometry(0.026, 0.056, 10);
      this.disposables.push(ringGeo, headGeo);

      const holder = new THREE.Group();
      holder.position.copy(center);
      if (center.lengthSq() > 1e-4) {
        holder.lookAt(center.clone().multiplyScalar(2));
      }

      const ring = new THREE.Mesh(ringGeo, mat);
      ring.renderOrder = 16;
      const head = new THREE.Mesh(headGeo, mat);
      const endAngle = Math.PI * 1.65;
      head.position.set(Math.cos(endAngle) * 0.085, Math.sin(endAngle) * 0.085, 0);
      const tan = new THREE.Vector3(-Math.sin(endAngle), Math.cos(endAngle), 0).normalize();
      head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      head.renderOrder = 17;

      holder.add(ring, head);
      this.group.add(holder);
    });
  }

  clear(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }

  dispose(): void {
    this.clear();
  }
}
