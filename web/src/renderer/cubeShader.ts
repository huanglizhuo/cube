/**
 * WebGL2 custom ShaderMaterial and static BufferGeometry builder for 4D polytope puzzles.
 *
 * Matrix convention note:
 *   `engine/math4d.ts` uses row-major flat arrays with row-vector multiplication: v' = v * M.
 *   THREE.Matrix4.fromArray(m) places `m` into WebGL's column-major storage, so GLSL sees M^T.
 *   Therefore in GLSL, `uMat * v` equals `v * M` in math4d.ts EXACTLY.
 */
import * as THREE from 'three';
import { dot4, normalize4, type PuzzleDef } from '../engine';
import { createSymbolAtlas } from './palettes';

export const STICKER_TEX_WIDTH = 256;

export interface StickerFlagLevels {
  normal: number;
  dimmed: number;
  hovered: number;
  pulse: number;
  active: number;
}

export const FLAG_HIGHLIGHT: StickerFlagLevels = {
  normal: 0,
  dimmed: 64,
  hovered: 128,
  pulse: 192,
  active: 255,
};

export const FLAG_ALPHA_OPAQUE = 255;
export const FLAG_ALPHA_GHOST = 30; // ~12% opacity for filtered-out stickers
export const FLAG_ALPHA_HIDDEN = 0;

/**
 * Uploads a row-major flat 4x4 matrix from `engine/math4d.ts` into a THREE.Matrix4
 * so that GLSL `target * vec4` matches row-vector `vec * m` in JavaScript.
 */
export function uploadRowMat4(target: THREE.Matrix4, m: ArrayLike<number>): THREE.Matrix4 {
  return target.fromArray(m);
}

/**
 * Pure 4D-space front-cell visibility test matching `PuzzleDef.computeFrame`'s
 * `volume < 0` cull condition. Used to cross-validate the shader's culling math in tests.
 */
export function isFaceFacingEye(
  stickerCenter: ArrayLike<number>,
  faceCenter: ArrayLike<number>,
  faceNormal: ArrayLike<number>,
  faceShrink: number,
  rotScaleMat: ArrayLike<number>,
  eyeW: number,
  twistMat?: ArrayLike<number> | null,
): boolean {
  let sx = (stickerCenter[0] - faceCenter[0]) * faceShrink + faceCenter[0];
  let sy = (stickerCenter[1] - faceCenter[1]) * faceShrink + faceCenter[1];
  let sz = (stickerCenter[2] - faceCenter[2]) * faceShrink + faceCenter[2];
  let sw = (stickerCenter[3] - faceCenter[3]) * faceShrink + faceCenter[3];

  let nx = faceNormal[0];
  let ny = faceNormal[1];
  let nz = faceNormal[2];
  let nw = faceNormal[3];

  if (twistMat) {
    const tx = sx * twistMat[0] + sy * twistMat[4] + sz * twistMat[8] + sw * twistMat[12];
    const ty = sx * twistMat[1] + sy * twistMat[5] + sz * twistMat[9] + sw * twistMat[13];
    const tz = sx * twistMat[2] + sy * twistMat[6] + sz * twistMat[10] + sw * twistMat[14];
    const tw = sx * twistMat[3] + sy * twistMat[7] + sz * twistMat[11] + sw * twistMat[15];
    sx = tx;
    sy = ty;
    sz = tz;
    sw = tw;

    const rnx = nx * twistMat[0] + ny * twistMat[4] + nz * twistMat[8] + nw * twistMat[12];
    const rny = nx * twistMat[1] + ny * twistMat[5] + nz * twistMat[9] + nw * twistMat[13];
    const rnz = nx * twistMat[2] + ny * twistMat[6] + nz * twistMat[10] + nw * twistMat[14];
    const rnw = nx * twistMat[3] + ny * twistMat[7] + nz * twistMat[11] + nw * twistMat[15];
    nx = rnx;
    ny = rny;
    nz = rnz;
    nw = rnw;
  }

  const px = sx * rotScaleMat[0] + sy * rotScaleMat[4] + sz * rotScaleMat[8] + sw * rotScaleMat[12];
  const py = sx * rotScaleMat[1] + sy * rotScaleMat[5] + sz * rotScaleMat[9] + sw * rotScaleMat[13];
  const pz = sx * rotScaleMat[2] + sy * rotScaleMat[6] + sz * rotScaleMat[10] + sw * rotScaleMat[14];
  const pw = sx * rotScaleMat[3] + sy * rotScaleMat[7] + sz * rotScaleMat[11] + sw * rotScaleMat[15];

  const vx = nx * rotScaleMat[0] + ny * rotScaleMat[4] + nz * rotScaleMat[8] + nw * rotScaleMat[12];
  const vy = nx * rotScaleMat[1] + ny * rotScaleMat[5] + nz * rotScaleMat[9] + nw * rotScaleMat[13];
  const vz = nx * rotScaleMat[2] + ny * rotScaleMat[6] + nz * rotScaleMat[10] + nw * rotScaleMat[14];
  const vw = nx * rotScaleMat[3] + ny * rotScaleMat[7] + nz * rotScaleMat[11] + nw * rotScaleMat[15];

  const ex = -px;
  const ey = -py;
  const ez = -pz;
  const ew = eyeW - pw;

  return ex * vx + ey * vy + ez * vz + ew * vw > 0;
}

export interface CubeShaderBundle {
  geometry: THREE.BufferGeometry;
  opaqueMaterial: THREE.ShaderMaterial;
  translucentMaterial: THREE.ShaderMaterial;
  stickerTex: THREE.DataTexture;
  stickerTexData: Uint8Array;
  flagTex: THREE.DataTexture;
  flagTexData: Uint8Array;
  symbolAtlas: THREE.CanvasTexture;
  texWidth: number;
  texHeight: number;
  uniforms: CubeShaderUniforms;
  dispose: () => void;
}

export interface CubeShaderUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uView4d: THREE.IUniform<THREE.Matrix4>;
  uTwistMat: THREE.IUniform<THREE.Matrix4>;
  uFaceShrink: THREE.IUniform<number>;
  uStickerShrink: THREE.IUniform<number>;
  uEyeW: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uStickerTex: THREE.IUniform<THREE.DataTexture>;
  uFlagTex: THREE.IUniform<THREE.DataTexture>;
  uSymbolAtlas: THREE.IUniform<THREE.CanvasTexture>;
  uShowSymbols: THREE.IUniform<number>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uIsDark: THREE.IUniform<number>;
  uTexSize: THREE.IUniform<THREE.Vector2>;
  uPassMode: THREE.IUniform<number>;
}

/**
 * Builds a single static BufferGeometry containing every sticker polygon of `def`,
 * fan-triangulated with per-vertex 4D attributes and polygon-local UVs.
 */
export function buildPuzzleGeometry(def: PuzzleDef): THREE.BufferGeometry {
  const {
    nStickers,
    sticker2face,
    faceCenters,
    faceNormals,
    stickerCenters,
    stickerPolyStart,
    polyVertStart,
    polyVerts,
    vertRel,
  } = def.data;

  // Count total output vertices after fan triangulation.
  let totalVerts = 0;
  for (let s = 0; s < nStickers; s++) {
    const pStart = stickerPolyStart[s];
    const pEnd = stickerPolyStart[s + 1];
    for (let p = pStart; p < pEnd; p++) {
      const len = polyVertStart[p + 1] - polyVertStart[p];
      if (len >= 3) {
        totalVerts += (len - 2) * 3;
      }
    }
  }

  const positions = new Float32Array(totalVerts * 3); // dummy bounding pos (updated by shader)
  const aStickerIdx = new Float32Array(totalVerts);
  const aFaceCenter = new Float32Array(totalVerts * 4);
  const aFaceNormal = new Float32Array(totalVerts * 4);
  const aStickerCenter = new Float32Array(totalVerts * 4);
  const aVertRel = new Float32Array(totalVerts * 4);
  const aPolyUv = new Float32Array(totalVerts * 2);
  const aPolySides = new Float32Array(totalVerts);

  let cursor = 0;
  const polyU: number[] = [];
  const polyV: number[] = [];

  for (let s = 0; s < nStickers; s++) {
    const f = sticker2face[s];
    const f4 = f * 4;
    const s4 = s * 4;

    const fcx = faceCenters[f4];
    const fcy = faceCenters[f4 + 1];
    const fcz = faceCenters[f4 + 2];
    const fcw = faceCenters[f4 + 3];

    const fnx = faceNormals[f4];
    const fny = faceNormals[f4 + 1];
    const fnz = faceNormals[f4 + 2];
    const fnw = faceNormals[f4 + 3];

    const scx = stickerCenters[s4];
    const scy = stickerCenters[s4 + 1];
    const scz = stickerCenters[s4 + 2];
    const scw = stickerCenters[s4 + 3];

    const pStart = stickerPolyStart[s];
    const pEnd = stickerPolyStart[s + 1];

    for (let p = pStart; p < pEnd; p++) {
      const vStart = polyVertStart[p];
      const vEnd = polyVertStart[p + 1];
      const len = vEnd - vStart;
      if (len < 3) continue;

      // Compute polygon centroid in vertRel space.
      let cx = 0;
      let cy = 0;
      let cz = 0;
      let cw = 0;
      for (let i = 0; i < len; i++) {
        const vi4 = polyVerts[vStart + i] * 4;
        cx += vertRel[vi4];
        cy += vertRel[vi4 + 1];
        cz += vertRel[vi4 + 2];
        cw += vertRel[vi4 + 3];
      }
      const invLen = 1 / len;
      cx *= invLen;
      cy *= invLen;
      cz *= invLen;
      cw *= invLen;

      // Orthonormal 2D basis (uAxis, vAxis) in the polygon's plane.
      const i0 = polyVerts[vStart] * 4;
      const i1 = polyVerts[vStart + 1] * 4;
      const e1 = [
        vertRel[i1] - vertRel[i0],
        vertRel[i1 + 1] - vertRel[i0 + 1],
        vertRel[i1 + 2] - vertRel[i0 + 2],
        vertRel[i1 + 3] - vertRel[i0 + 3],
      ];
      const uAxis = normalize4(e1);

      const i2 = polyVerts[vStart + 2] * 4;
      const e2 = [
        vertRel[i2] - vertRel[i0],
        vertRel[i2 + 1] - vertRel[i0 + 1],
        vertRel[i2 + 2] - vertRel[i0 + 2],
        vertRel[i2 + 3] - vertRel[i0 + 3],
      ];
      const proj = dot4(e2, uAxis);
      const vAxis = normalize4([
        e2[0] - proj * uAxis[0],
        e2[1] - proj * uAxis[1],
        e2[2] - proj * uAxis[2],
        e2[3] - proj * uAxis[3],
      ]);

      // Project polygon vertices into local 2D plane and scale to fit [-1, 1].
      polyU.length = len;
      polyV.length = len;
      let maxExtent = 1e-6;
      for (let i = 0; i < len; i++) {
        const vi4 = polyVerts[vStart + i] * 4;
        const dx = vertRel[vi4] - cx;
        const dy = vertRel[vi4 + 1] - cy;
        const dz = vertRel[vi4 + 2] - cz;
        const dw = vertRel[vi4 + 3] - cw;
        const u = dx * uAxis[0] + dy * uAxis[1] + dz * uAxis[2] + dw * uAxis[3];
        const v = dx * vAxis[0] + dy * vAxis[1] + dz * vAxis[2] + dw * vAxis[3];
        polyU[i] = u;
        polyV[i] = v;
        const r = Math.hypot(u, v);
        if (r > maxExtent) maxExtent = r;
      }
      const invExtent = 1 / maxExtent;

      const writeVert = (localIdx: number) => {
        const vi = polyVerts[vStart + localIdx];
        const vi4 = vi * 4;
        const c2 = cursor * 2;
        const c3 = cursor * 3;
        const c4 = cursor * 4;

        positions[c3] = (scx + vertRel[vi4]) / def.circumRadius;
        positions[c3 + 1] = (scy + vertRel[vi4 + 1]) / def.circumRadius;
        positions[c3 + 2] = (scz + vertRel[vi4 + 2]) / def.circumRadius;

        aStickerIdx[cursor] = s;
        aFaceCenter[c4] = fcx;
        aFaceCenter[c4 + 1] = fcy;
        aFaceCenter[c4 + 2] = fcz;
        aFaceCenter[c4 + 3] = fcw;

        aFaceNormal[c4] = fnx;
        aFaceNormal[c4 + 1] = fny;
        aFaceNormal[c4 + 2] = fnz;
        aFaceNormal[c4 + 3] = fnw;

        aStickerCenter[c4] = scx;
        aStickerCenter[c4 + 1] = scy;
        aStickerCenter[c4 + 2] = scz;
        aStickerCenter[c4 + 3] = scw;

        aVertRel[c4] = vertRel[vi4];
        aVertRel[c4 + 1] = vertRel[vi4 + 1];
        aVertRel[c4 + 2] = vertRel[vi4 + 2];
        aVertRel[c4 + 3] = vertRel[vi4 + 3];

        aPolyUv[c2] = polyU[localIdx] * invExtent;
        aPolyUv[c2 + 1] = polyV[localIdx] * invExtent;
        aPolySides[cursor] = len;

        cursor++;
      };

      for (let k = 1; k < len - 1; k++) {
        writeVert(0);
        writeVert(k);
        writeVert(k + 1);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aStickerIdx', new THREE.BufferAttribute(aStickerIdx, 1));
  geometry.setAttribute('aFaceCenter', new THREE.BufferAttribute(aFaceCenter, 4));
  geometry.setAttribute('aFaceNormal', new THREE.BufferAttribute(aFaceNormal, 4));
  geometry.setAttribute('aStickerCenter', new THREE.BufferAttribute(aStickerCenter, 4));
  geometry.setAttribute('aVertRel', new THREE.BufferAttribute(aVertRel, 4));
  geometry.setAttribute('aPolyUv', new THREE.BufferAttribute(aPolyUv, 2));
  geometry.setAttribute('aPolySides', new THREE.BufferAttribute(aPolySides, 1));
  // Generous bounding sphere so Three.js never frustum-culls dynamic 4D projections.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 8);
  return geometry;
}

const VERTEX_SHADER = /* glsl */ `
precision highp float;
precision highp int;

in float aStickerIdx;
in vec4 aFaceCenter;
in vec4 aFaceNormal;
in vec4 aStickerCenter;
in vec4 aVertRel;
in vec2 aPolyUv;
in float aPolySides;

uniform mat4 uView4d;
uniform mat4 uTwistMat;
uniform float uFaceShrink;
uniform float uStickerShrink;
uniform float uEyeW;
uniform sampler2D uStickerTex;
uniform sampler2D uFlagTex;
uniform vec2 uTexSize;

out vec3 vPos3;
out vec4 vColor;
out vec4 vFlag;
out vec2 vPolyUv;
out float vDepthW;
out float vCulled;

void main() {
  int idx = int(aStickerIdx + 0.5);
  int texW = int(uTexSize.x + 0.5);
  ivec2 coord = ivec2(idx % texW, idx / texW);

  vec4 stickerColor = texelFetch(uStickerTex, coord, 0);
  vec4 flags = texelFetch(uFlagTex, coord, 0);

  // Shrink sticker inside cell, then shrink cell toward polytope center.
  vec4 pSticker = (aStickerCenter - aFaceCenter) * uFaceShrink + aFaceCenter;
  vec4 pVert = (aVertRel * uStickerShrink + (aStickerCenter - aFaceCenter)) * uFaceShrink + aFaceCenter;
  vec4 nFace = aFaceNormal;

  // Apply twist matrix only if sticker participates in active twist slice.
  if (flags.r > 0.5) {
    pSticker = uTwistMat * pSticker;
    pVert = uTwistMat * pVert;
    nFace = uTwistMat * nFace;
  }

  // Transform to 4D view space (uView4d already includes 1 / circumRadius scale).
  vec4 psView = uView4d * pSticker;
  vec4 pvView = uView4d * pVert;
  vec4 nView = uView4d * nFace;

  // Exact 4D front-cell cull matching PuzzleDef.computeFrame (hides outer 8th cell).
  vec4 eyePos = vec4(0.0, 0.0, 0.0, uEyeW);
  float facing = dot(eyePos - psView, nView);
  float wDist = uEyeW - pvView.w;

  bool isHidden = (facing <= 0.0) || (wDist <= 0.05) || (flags.a < 0.008);
  if (isHidden) {
    vCulled = 1.0;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vPos3 = vec3(0.0);
    vColor = vec4(0.0);
    vFlag = vec4(0.0);
    vPolyUv = aPolyUv;
    vDepthW = 1.0;
    return;
  }

  float pScale = uEyeW / wDist;
  vec3 pos3 = pvView.xyz * pScale;

  vCulled = 0.0;
  vPos3 = pos3;
  vColor = stickerColor;
  vFlag = flags;
  vPolyUv = aPolyUv;
  vDepthW = wDist;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos3, 1.0);
}
`;

const FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp int;

uniform float uTime;
uniform sampler2D uSymbolAtlas;
uniform float uShowSymbols;
uniform vec3 uSunDir;
uniform float uIsDark;
uniform float uPassMode; // 0.0 = opaque pass, 1.0 = translucent ghost pass

in vec3 vPos3;
in vec4 vColor;
in vec4 vFlag;
in vec2 vPolyUv;
in float vDepthW;
in float vCulled;

out vec4 fragColor;

void main() {
  if (vCulled > 0.5) discard;

  float alpha = vFlag.a * vColor.a;
  if (uPassMode < 0.5) {
    if (alpha < 0.98) discard;
  } else {
    if (alpha >= 0.98 || alpha < 0.01) discard;
  }

  // Facet normal via screen-space derivatives of projected 3D position.
  vec3 dx = dFdx(vPos3);
  vec3 dy = dFdy(vPos3);
  vec3 rawN = cross(dx, dy);
  float lenN = length(rawN);
  vec3 n = lenN > 1e-7 ? rawN / lenN : vec3(0.0, 0.0, 1.0);

  vec3 viewDir = normalize(cameraPosition - vPos3);
  if (dot(n, viewDir) < 0.0) n = -n;

  vec3 lightDir = normalize(uSunDir);
  vec3 fillDir = normalize(vec3(-0.65, -0.45, 0.55));
  vec3 halfVec = normalize(lightDir + viewDir);

  float diff = max(dot(n, lightDir), 0.0);
  float fillDiff = max(dot(n, fillDir), 0.0);
  float spec = pow(max(dot(n, halfVec), 0.0), 40.0);
  float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.8);

  // Subtle ambient + hemisphere shading tuned for both dark & light themes.
  float hemi = 0.5 + 0.5 * n.y;
  float ambient = mix(0.46, 0.34, uIsDark) + hemi * 0.12;
  float diffuse = diff * 0.56 + fillDiff * 0.18;

  vec3 baseColor = vColor.rgb;
  vec3 lit = baseColor * (ambient + diffuse);
  lit += vec3(1.0) * spec * mix(0.14, 0.22, uIsDark);
  lit += mix(baseColor, vec3(1.0), 0.45) * rim * mix(0.06, 0.16, uIsDark);

  // Depth cue: slightly fade stickers deeper in W for crisp spatial layering.
  float depthCue = clamp(1.0 - (vDepthW - 1.2) * 0.08, 0.80, 1.05);
  lit *= depthCue;

  // Highlight / hover / pulse states encoded in vFlag.g:
  //   0    -> normal
  //   0.25 -> subtle dim (sibling hover/drag)
  //   0.50 -> hovered sticker
  //   0.75 -> piece-finder / target breathing pulse
  //   1.00 -> active twist/drag/follow-along focus
  float h = vFlag.g;
  if (h > 0.12 && h < 0.38) {
    lit *= mix(0.90, 0.72, uIsDark);
  } else if (h >= 0.38 && h < 0.62) {
    lit = mix(lit * 1.18, vec3(1.0), 0.16);
  } else if (h >= 0.62 && h < 0.88) {
    float pulse = 0.5 + 0.5 * sin(uTime * 5.2);
    vec3 glowColor = mix(vec3(0.15, 0.92, 1.0), vec3(1.0, 0.98, 0.9), pulse);
    lit = mix(lit * (1.08 + 0.25 * pulse), glowColor, 0.18 + 0.22 * pulse);
    if (alpha < 0.5) alpha = 0.85;
  } else if (h >= 0.88) {
    float pulse = 0.5 + 0.5 * sin(uTime * 6.5);
    lit = mix(lit * 1.24, vec3(1.0, 0.95, 0.75), 0.14 + 0.12 * pulse);
  }

  // Subtle polygon border bevel for unmistakable piece separation.
  float rUv = length(vPolyUv);
  float edgeShade = smoothstep(0.66, 0.98, rUv);
  lit *= 1.0 - edgeShade * mix(0.08, 0.16, uIsDark);

  // Subtle crisp rim on ghosted (filtered-out) stickers so spatial context stays readable.
  if (uPassMode >= 0.5) {
    float ghostEdge = smoothstep(0.76, 0.96, rUv);
    alpha = clamp(alpha + ghostEdge * mix(0.10, 0.14, uIsDark), 0.0, 1.0);
  }

  // Crisp symbol overlay sampled from 4x4 atlas.
  if (uShowSymbols > 0.5 && alpha > 0.25) {
    int symIdx = int(vFlag.b * 255.0 + 0.5) % 16;
    float col = float(symIdx % 4);
    float row = float(symIdx / 4);
    vec2 localUv = vPolyUv * 0.72 + 0.5;
    if (localUv.x > 0.0 && localUv.x < 1.0 && localUv.y > 0.0 && localUv.y < 1.0) {
      // Flip Y inside atlas cell because canvas Y grows downward while UV Y grows upward.
      vec2 atlasUv = vec2(
        (col + localUv.x) * 0.25,
        (row + (1.0 - localUv.y)) * 0.25
      );
      vec4 symSample = texture(uSymbolAtlas, atlasUv);
      float glyph = symSample.r;
      float halo = symSample.g * (1.0 - glyph);
      float luma = dot(baseColor, vec3(0.299, 0.587, 0.114));
      vec3 glyphColor = luma > 0.55 ? vec3(0.07, 0.09, 0.14) : vec3(0.98, 0.99, 1.0);
      vec3 haloColor = luma > 0.55 ? vec3(1.0, 1.0, 1.0) : vec3(0.05, 0.07, 0.12);
      lit = mix(lit, haloColor, halo * 0.45);
      lit = mix(lit, glyphColor, glyph * 0.92);
    }
  }

  fragColor = vec4(clamp(lit, 0.0, 1.0), alpha);
}
`;

export function createCubeShaderBundle(def: PuzzleDef): CubeShaderBundle {
  const geometry = buildPuzzleGeometry(def);

  const texWidth = STICKER_TEX_WIDTH;
  const texHeight = Math.max(1, Math.ceil(def.nStickers / texWidth));
  const pixelCount = texWidth * texHeight;

  const stickerTexData = new Uint8Array(pixelCount * 4);
  const flagTexData = new Uint8Array(pixelCount * 4);

  // Initialize flags: opaque alpha, face index mod 16 in B channel.
  for (let s = 0; s < def.nStickers; s++) {
    const o = s * 4;
    stickerTexData[o] = 220;
    stickerTexData[o + 1] = 220;
    stickerTexData[o + 2] = 220;
    stickerTexData[o + 3] = 255;

    flagTexData[o] = 0;
    flagTexData[o + 1] = FLAG_HIGHLIGHT.normal;
    flagTexData[o + 2] = def.sticker2face[s] % 16;
    flagTexData[o + 3] = FLAG_ALPHA_OPAQUE;
  }

  const makeDataTex = (data: Uint8Array) => {
    const tex = new THREE.DataTexture(data, texWidth, texHeight, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.flipY = false;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const stickerTex = makeDataTex(stickerTexData);
  const flagTex = makeDataTex(flagTexData);
  const symbolAtlas = createSymbolAtlas(128);

  const sharedUniforms: CubeShaderUniforms = {
    uView4d: { value: new THREE.Matrix4() },
    uTwistMat: { value: new THREE.Matrix4() },
    uFaceShrink: { value: 0.90 },
    uStickerShrink: { value: 0.88 },
    uEyeW: { value: 2.0 },
    uTime: { value: 0 },
    uStickerTex: { value: stickerTex },
    uFlagTex: { value: flagTex },
    uSymbolAtlas: { value: symbolAtlas },
    uShowSymbols: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.55, 0.78, 0.72).normalize() },
    uIsDark: { value: 1 },
    uTexSize: { value: new THREE.Vector2(texWidth, texHeight) },
    uPassMode: { value: 0 },
  };

  const opaqueMaterial = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: sharedUniforms,
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
    depthTest: true,
  });

  // Translucent pass shares every uniform except uPassMode.
  const translucentUniforms: CubeShaderUniforms = {
    ...sharedUniforms,
    uPassMode: { value: 1 },
  };

  const translucentMaterial = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: translucentUniforms,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });

  return {
    geometry,
    opaqueMaterial,
    translucentMaterial,
    stickerTex,
    stickerTexData,
    flagTex,
    flagTexData,
    symbolAtlas,
    texWidth,
    texHeight,
    uniforms: sharedUniforms,
    dispose: () => {
      geometry.dispose();
      opaqueMaterial.dispose();
      translucentMaterial.dispose();
      stickerTex.dispose();
      flagTex.dispose();
      symbolAtlas.dispose();
    },
  };
}
