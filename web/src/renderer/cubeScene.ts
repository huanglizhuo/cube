/**
 * CubeScene: self-contained Three.js WebGL2 scene managing 4D polytope rendering,
 * animation queues, smooth 4D view transitions, picking, overlays, and camera framing.
 *
 * Runs an independent requestAnimationFrame loop with zero React re-renders.
 */
import * as THREE from 'three';
import {
  computeGripTwistMat,
  gramSchmidt4,
  identity4,
  makeRotationToCenter,
  makeRowRotMat4,
  mulMat4,
  mulVec4Mat4,
  NICE_VIEW_MAT4,
  scaleMat4,
  type Mat4,
  type Move,
  type ProjectedFrame,
  type PuzzleDef,
  type PuzzleState,
  type StateDiff,
} from '../engine';
import {
  createCubeShaderBundle,
  FLAG_ALPHA_GHOST,
  FLAG_ALPHA_OPAQUE,
  FLAG_HIGHLIGHT,
  uploadRowMat4,
  type CubeShaderBundle,
} from './cubeShader';
import {
  CycleArrowsOverlay,
  pointInTriangle2D,
  TwistArrowOverlay,
  type ProjectionParams,
} from './overlays';
import { resolveFaceColors, type PaletteMode, type RgbTuple, type ThemeMode } from './palettes';

export type AnimSpeed = 'slow' | 'normal' | 'fast';

const ANIM_DURATION_MS: Record<AnimSpeed, number> = {
  slow: 620,
  normal: 260,
  fast: 110,
};

export interface DragPreviewState {
  grip: number;
  dir: number;
  sliceMask: number;
  frac: number;
}

export interface ForcedTwistTarget {
  grip: number;
  dir: 1 | -1;
  sliceMask: number;
}

export interface TouchSelectionTarget {
  sticker: number;
  polyIndex: number;
  grip: number;
  sliceMask: number;
  face: number;
}

export interface PickResult {
  sticker: number;
  polyIndex: number;
  grip: number;
  cubie: number;
  face: number;
  depthNdc: number;
  twistable: boolean;
}

export interface CellScreenState {
  faceIndex: number;
  viewCenter: [number, number, number, number];
  w: number;
  status: 'center' | 'visible' | 'culled';
  screenX: number;
  screenY: number;
  colorHex: string;
}

export interface CubeSceneOptions {
  theme?: ThemeMode;
  paletteMode?: PaletteMode;
  animSpeed?: AnimSpeed;
  faceShrink?: number;
  stickerShrink?: number;
  eyeW?: number;
  showSymbols?: boolean;
  onStats?: (stats: { fps: number; queuedMoves: number }) => void;
  onMoveComplete?: (move: Move) => void;
  onViewChange?: () => void;
}

interface QueuedTwist {
  grip: number;
  dir: number;
  sliceMask: number;
  preColors: Int32Array;
  postColors: Int32Array;
  progress: number;
  durationMs: number;
  onComplete?: () => void;
}

interface ViewTween {
  startView: Mat4;
  targetFaceViewPos: [number, number, number, number];
  elapsedMs: number;
  durationMs: number;
}

interface ResetTween {
  startView: Mat4;
  targetView: Mat4;
  startCamDist: number;
  targetCamDist: number;
  elapsedMs: number;
  durationMs: number;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const TARGET_FRAME_FILL = 0.80;

/**
 * Computes the maximum 3D projected radial distance across visible sticker vertices.
 */
export function computeVisibleBoundingRadius(def: PuzzleDef, frame: ProjectedFrame): number {
  const verts = frame.verts;
  const visList = frame.visibleStickerList;
  const { stickerPolyStart, polyVertStart, polyVerts } = def.data;
  let maxR = 0;

  for (let vi = 0; vi < visList.length; vi++) {
    const s = visList[vi];
    const pStart = stickerPolyStart[s];
    const pEnd = stickerPolyStart[s + 1];
    for (let p = pStart; p < pEnd; p++) {
      const vStart = polyVertStart[p];
      const vEnd = polyVertStart[p + 1];
      for (let k = vStart; k < vEnd; k++) {
        const i3 = polyVerts[k] * 3;
        const r = Math.hypot(verts[i3], verts[i3 + 1], verts[i3 + 2]);
        if (Number.isFinite(r) && r > maxR) {
          maxR = r;
        }
      }
    }
  }

  return maxR > 1e-4 ? maxR : 1.0;
}

/**
 * Computes the perspective camera distance so a bounding sphere of radius `maxR`
 * fills `targetFill` (default 80%) of the viewport's narrower dimension.
 */
export function computeAutoFrameDistance(
  maxR: number,
  fovDeg: number,
  width: number,
  height: number,
  targetFill = TARGET_FRAME_FILL,
  bottomOffsetPx = 0,
): number {
  const safeR = Number.isFinite(maxR) && maxR > 1e-4 ? maxR : 1.0;
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const fovRad = THREE.MathUtils.degToRad(fovDeg);
  const tanHalfFov = Math.tan(fovRad * 0.5);
  const aspect = safeW / safeH;
  const limitingHalfFov = aspect < 1 ? Math.atan(tanHalfFov * aspect) : fovRad * 0.5;
  const sinHalfAngle = Math.sin(Math.atan(targetFill * Math.tan(limitingHalfFov)));
  const baseDist = Math.max(1.2, safeR / Math.max(1e-4, sinHalfAngle));

  if (bottomOffsetPx <= 0) return baseDist;

  const effectiveHeight = Math.max(200, Math.min(safeH, safeH - bottomOffsetPx));
  const effVertTan = tanHalfFov * (effectiveHeight / safeH);
  const bottomDist = Math.max(
    1.2,
    safeR / Math.max(1e-4, Math.sin(Math.atan(targetFill * effVertTan))),
  );
  return Math.max(baseDist, bottomDist);
}

function getEffectivePixelRatio(viewportWidth: number): number {
  const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const isCoarse =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const cap = viewportWidth < 768 || isCoarse ? 1.5 : 2;
  return Math.min(rawDpr, cap);
}

export class CubeScene {
  readonly container: HTMLElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly twistArrow = new TwistArrowOverlay();
  readonly cycleArrows = new CycleArrowsOverlay();

  private def: PuzzleDef | null = null;
  private state: PuzzleState | null = null;
  private shaderBundle: CubeShaderBundle | null = null;
  private opaqueMesh: THREE.Mesh | null = null;
  private translucentMesh: THREE.Mesh | null = null;

  private faceColors: RgbTuple[] = [];
  private paletteMode: PaletteMode;
  private theme: ThemeMode;
  private animSpeed: AnimSpeed;
  private faceShrink: number;
  private stickerShrink: number;
  private eyeW: number;
  private showSymbols: boolean;

  private view4d: Mat4 = new Float64Array(NICE_VIEW_MAT4);
  private readonly identityTwistMat = identity4();
  private readonly scratchTwistMat = identity4();
  private readonly scratchRotScale = identity4();

  private baseCameraDist = 4.6;
  private cameraDist = 4.6;
  private zoomFactor = 1.0;
  private minCameraDist = 1.2;
  private maxCameraDist = 14.0;

  private targetSidebarOffset = 0;
  private currentSidebarOffset = 0;
  private targetBottomOffset = 0;
  private currentBottomOffset = 0;
  private width = 1;
  private height = 1;

  // Per-sticker visual state flags.
  private hoveredSticker = -1;
  private hoveredPoly = -1;
  private selectedTouchTarget: TouchSelectionTarget | null = null;
  private filteredStickers: Uint8Array | null = null; // 1 = visible, 0 = ghosted
  private pulsingCubies: Set<number> = new Set();
  private highlightedStickers: Map<number, number> = new Map();
  private activeDiff: StateDiff | null = null;

  private dragPreview: DragPreviewState | null = null;
  private forcedTwistTarget: ForcedTwistTarget | null = null;
  private twistQueue: QueuedTwist[] = [];
  private viewTween: ViewTween | null = null;
  private resetTween: ResetTween | null = null;

  private colorsDirty = true;
  private flagsDirty = true;
  private diffDirty = false;
  private frameCache: ProjectedFrame | null = null;
  private frameCacheDirty = true;

  private rafId: number | null = null;
  private lastTimeMs = 0;
  private elapsedSec = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private lastStatsTimeMs = 0;
  private disposed = false;

  private readonly resizeObserver: ResizeObserver;
  private readonly onStats?: CubeSceneOptions['onStats'];
  private readonly onMoveComplete?: CubeSceneOptions['onMoveComplete'];
  private readonly onViewChange?: CubeSceneOptions['onViewChange'];

  constructor(container: HTMLElement, options: CubeSceneOptions = {}) {
    this.container = container;
    this.theme = options.theme ?? 'dark';
    this.paletteMode = options.paletteMode ?? 'default';
    this.animSpeed = options.animSpeed ?? 'normal';
    this.faceShrink = options.faceShrink ?? 0.60;
    this.stickerShrink = options.stickerShrink ?? 0.65;
    this.eyeW = Math.max(1.05, options.eyeW ?? 1.50);
    this.showSymbols = options.showSymbols ?? false;
    this.onStats = options.onStats;
    this.onMoveComplete = options.onMoveComplete;
    this.onViewChange = options.onViewChange;

    this.scene = new THREE.Scene();
    this.scene.add(this.twistArrow.group);
    this.scene.add(this.cycleArrows.group);

    this.width = Math.max(1, container.clientWidth);
    this.height = Math.max(1, container.clientHeight);

    this.camera = new THREE.PerspectiveCamera(36, this.width / this.height, 0.05, 100);
    this.camera.position.set(0, 0, this.cameraDist);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(getEffectivePixelRatio(this.width));
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTimeMs = performance.now();
    this.lastStatsTimeMs = this.lastTimeMs;
    this.startLoop();
  }

  get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  getPuzzleDef(): PuzzleDef | null {
    return this.def;
  }

  getPuzzleState(): PuzzleState | null {
    return this.state;
  }

  getView4d(): Mat4 {
    return new Float64Array(this.view4d);
  }

  getFaceColors(): readonly RgbTuple[] {
    return this.faceColors;
  }

  getProjectionParams(): ProjectionParams {
    return {
      viewMat: this.view4d,
      faceShrink: this.faceShrink,
      stickerShrink: this.stickerShrink,
      eyeW: this.eyeW,
    };
  }

  getTheme(): ThemeMode {
    return this.theme;
  }

  isAnimatingTwist(): boolean {
    return this.twistQueue.length > 0;
  }

  /**
   * Loads a PuzzleDef + PuzzleState into the GPU scene, disposing any previous puzzle resources.
   */
  loadPuzzle(def: PuzzleDef, state: PuzzleState, preserveView = false): void {
    this.clearPuzzleMeshes();
    this.def = def;
    this.state = state;
    this.twistQueue = [];
    this.dragPreview = null;
    this.forcedTwistTarget = null;
    this.hoveredSticker = -1;
    this.hoveredPoly = -1;
    this.selectedTouchTarget = null;
    this.filteredStickers = null;
    this.pulsingCubies.clear();
    this.highlightedStickers.clear();
    this.activeDiff = null;
    this.cycleArrows.clear();
    this.twistArrow.hide();

    this.faceColors = resolveFaceColors(def.faceColors, def.nFaces, this.paletteMode);

    const bundle = createCubeShaderBundle(def);
    bundle.uniforms.uFaceShrink.value = this.faceShrink;
    bundle.uniforms.uStickerShrink.value = this.stickerShrink;
    bundle.uniforms.uEyeW.value = this.eyeW;
    bundle.uniforms.uShowSymbols.value = this.showSymbols ? 1 : 0;
    bundle.uniforms.uIsDark.value = this.theme === 'dark' ? 1 : 0;
    this.shaderBundle = bundle;

    this.opaqueMesh = new THREE.Mesh(bundle.geometry, bundle.opaqueMaterial);
    this.opaqueMesh.frustumCulled = false;
    this.opaqueMesh.renderOrder = 1;

    this.translucentMesh = new THREE.Mesh(bundle.geometry, bundle.translucentMaterial);
    this.translucentMesh.frustumCulled = false;
    this.translucentMesh.renderOrder = 2;

    this.scene.add(this.opaqueMesh, this.translucentMesh);

    if (!preserveView) {
      this.view4d = new Float64Array(NICE_VIEW_MAT4);
      this.viewTween = null;
      this.resetTween = null;
    }

    this.zoomFactor = 1.0;
    this.frameCacheDirty = true;
    this.computeAutoFrame();
    this.colorsDirty = true;
    this.flagsDirty = true;
    this.diffDirty = this.activeDiff !== null;

    this.syncUniforms();
    this.flushTextures();
  }

  private clearPuzzleMeshes(): void {
    if (this.opaqueMesh) {
      this.scene.remove(this.opaqueMesh);
      this.opaqueMesh = null;
    }
    if (this.translucentMesh) {
      this.scene.remove(this.translucentMesh);
      this.translucentMesh = null;
    }
    if (this.shaderBundle) {
      this.shaderBundle.dispose();
      this.shaderBundle = null;
    }
  }

  /**
   * Computes the perspective camera distance so the projected polytope fills 80%
   * of the viewport's narrower dimension, preserving user `zoomFactor` on resize/parameter tweaks.
   */
  private computeAutoFrame(): void {
    if (!this.def) return;
    const frame = this.getCachedFrame();
    const maxR = frame ? computeVisibleBoundingRadius(this.def, frame) : 1.0;
    this.baseCameraDist = computeAutoFrameDistance(
      maxR,
      this.camera.fov,
      this.width,
      this.height,
      TARGET_FRAME_FILL,
      this.targetBottomOffset,
    );
    this.minCameraDist = Math.max(0.35, this.baseCameraDist * 0.35);
    this.maxCameraDist = this.baseCameraDist * 3.0;
    this.cameraDist = Math.max(
      this.minCameraDist,
      Math.min(this.maxCameraDist, this.baseCameraDist * this.zoomFactor),
    );
    this.camera.far = Math.max(100, this.maxCameraDist + maxR * 4);
    this.updateCameraTransform();
  }

  private updateCameraTransform(): void {
    this.camera.position.set(0, 0, this.cameraDist);
    this.camera.lookAt(0, 0, 0);
    this.applySidebarViewOffset();
  }

  private applySidebarViewOffset(): void {
    const w = this.width;
    const h = this.height;
    if (Math.abs(this.currentSidebarOffset) < 0.25 && Math.abs(this.currentBottomOffset) < 0.25) {
      this.camera.clearViewOffset();
    } else {
      // Positive sidebar offset shifts cube left; positive bottom offset shifts cube UP above a bottom sheet.
      this.camera.setViewOffset(
        w,
        h,
        this.currentSidebarOffset * 0.5,
        this.currentBottomOffset * 0.5,
        w,
        h,
      );
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  handleResize(): void {
    const nextW = Math.max(1, this.container.clientWidth);
    const nextH = Math.max(1, this.container.clientHeight);
    if (nextW === this.width && nextH === this.height) return;
    this.width = nextW;
    this.height = nextH;
    this.renderer.setPixelRatio(getEffectivePixelRatio(nextW));
    this.renderer.setSize(nextW, nextH, false);
    this.frameCacheDirty = true;
    if (this.def) {
      this.computeAutoFrame();
    } else {
      this.applySidebarViewOffset();
    }
  }

  setSidebarOffset(px: number): void {
    this.targetSidebarOffset = Math.max(0, px);
  }

  setBottomSheetOffset(px: number): void {
    const next = Math.max(0, px);
    if (Math.abs(next - this.targetBottomOffset) < 0.25) return;
    this.targetBottomOffset = next;
    if (this.def) {
      this.computeAutoFrame();
    }
  }

  setTheme(theme: ThemeMode): void {
    this.theme = theme;
    if (this.shaderBundle) {
      this.shaderBundle.uniforms.uIsDark.value = theme === 'dark' ? 1 : 0;
    }
    this.updateHoverArrow();
  }

  setPaletteMode(mode: PaletteMode, customColors?: readonly RgbTuple[]): void {
    this.paletteMode = mode;
    if (this.def) {
      this.faceColors = resolveFaceColors(this.def.faceColors, this.def.nFaces, mode, customColors);
      this.colorsDirty = true;
    }
  }

  setShowSymbols(show: boolean): void {
    this.showSymbols = show;
    if (this.shaderBundle) {
      this.shaderBundle.uniforms.uShowSymbols.value = show ? 1 : 0;
    }
  }

  setAnimSpeed(speed: AnimSpeed): void {
    this.animSpeed = speed;
  }

  setFaceShrink(val: number): void {
    this.faceShrink = Math.max(0.2, Math.min(1.0, val));
    if (this.shaderBundle) {
      this.shaderBundle.uniforms.uFaceShrink.value = this.faceShrink;
    }
    this.frameCacheDirty = true;
    this.computeAutoFrame();
    this.diffDirty = this.activeDiff !== null;
  }

  setStickerShrink(val: number): void {
    this.stickerShrink = Math.max(0.2, Math.min(1.0, val));
    if (this.shaderBundle) {
      this.shaderBundle.uniforms.uStickerShrink.value = this.stickerShrink;
    }
    this.frameCacheDirty = true;
    this.computeAutoFrame();
    this.diffDirty = this.activeDiff !== null;
  }

  setEyeW(val: number): void {
    this.eyeW = Math.max(1.05, Math.min(6.0, val));
    if (this.shaderBundle) {
      this.shaderBundle.uniforms.uEyeW.value = this.eyeW;
    }
    this.frameCacheDirty = true;
    this.computeAutoFrame();
    this.diffDirty = this.activeDiff !== null;
  }

  setDiffOverlay(diff: StateDiff | null): void {
    this.activeDiff = diff;
    this.diffDirty = true;
    if (!diff || !diff.hasChanges) {
      this.cycleArrows.clear();
    }
  }

  /**
   * Forces color texture refresh from current logical state (e.g. after reset/scramble).
   * Cancels any in-flight visual twists so display matches logic immediately.
   */
  syncState(clearQueue = true): void {
    if (clearQueue) {
      this.twistQueue = [];
      this.dragPreview = null;
    }
    this.colorsDirty = true;
    this.flagsDirty = true;
  }

  setHoveredSticker(sticker: number, polyIndex = -1): void {
    if (this.hoveredSticker === sticker && this.hoveredPoly === polyIndex) return;
    this.hoveredSticker = sticker;
    this.hoveredPoly = polyIndex;
    this.flagsDirty = true;
    this.updateHoverArrow();
  }

  setFilterMask(visibleStickers: Uint8Array | null): void {
    this.filteredStickers = visibleStickers;
    this.flagsDirty = true;
  }

  setPulsingCubies(cubieIndices: readonly number[]): void {
    this.pulsingCubies = new Set(cubieIndices);
    this.flagsDirty = true;
  }

  setHighlightedStickers(stickers: readonly number[], level: number = FLAG_HIGHLIGHT.active): void {
    this.highlightedStickers.clear();
    for (const s of stickers) {
      this.highlightedStickers.set(s, level);
    }
    this.flagsDirty = true;
  }

  setDragPreview(preview: DragPreviewState | null): void {
    this.dragPreview = preview;
    this.flagsDirty = true;
    this.updateHoverArrow();
  }

  /**
   * Swaps the active PuzzleState without rebuilding GPU geometry or resetting camera view.
   * Useful for instant Before/After toggles and sandbox isolation.
   */
  setDisplayState(state: PuzzleState, clearQueue = true): void {
    this.state = state;
    if (clearQueue) {
      this.twistQueue = [];
      this.dragPreview = null;
    }
    this.colorsDirty = true;
    this.flagsDirty = true;
    this.diffDirty = this.activeDiff !== null;
    this.updateHoverArrow();
  }

  setForcedTwistTarget(target: ForcedTwistTarget | null): void {
    this.forcedTwistTarget = target;
    this.flagsDirty = true;
    this.updateHoverArrow();
  }

  setSelectedTouchTarget(target: TouchSelectionTarget | null): void {
    this.selectedTouchTarget = target;
    this.flagsDirty = true;
    this.updateHoverArrow();
  }

  getSelectedTouchTarget(): TouchSelectionTarget | null {
    return this.selectedTouchTarget;
  }

  /**
   * Executes a twist on the currently selected touch target (two-step touch confirmation)
   * and clears the selection so accidental double-twists cannot happen.
   */
  commitSelectedTouchTwist(dir: 1 | -1): boolean {
    const target = this.selectedTouchTarget;
    if (!target) return false;
    const ok = this.enqueueTwist(target.grip, dir, target.sliceMask);
    this.selectedTouchTarget = null;
    this.flagsDirty = true;
    this.updateHoverArrow();
    return ok;
  }

  /**
   * Finds the best visible anchor sticker for displaying a twist arrow on `(grip, sliceMask)`.
   */
  private findAnchorStickerForGrip(grip: number, sliceMask: number): { sticker: number; polyIndex: number } | null {
    if (!this.def) return null;
    const def = this.def;
    const face = def.grip2face[grip];
    const mask = def.getGripSliceMask(grip, sliceMask);
    const frame = this.getCachedFrame();
    const { polyGrip, stickerPolyStart, sticker2face } = def.data;

    let bestSticker = -1;
    let bestPoly = -1;
    let bestScore = -Infinity;

    for (let s = 0; s < def.nStickers; s++) {
      if (mask[s] === 0) continue;
      const isVisible = frame ? frame.visibleStickers[s] === 1 : true;
      const sameFace = sticker2face[s] === face;
      const pStart = stickerPolyStart[s];
      const pEnd = stickerPolyStart[s + 1];
      let matchedPoly = -1;
      for (let p = pStart; p < pEnd; p++) {
        if (polyGrip[p] === grip) {
          matchedPoly = p;
          break;
        }
      }
      if (matchedPoly === -1) matchedPoly = pStart;

      // Prefer visible stickers directly belonging to the grip's face and polygon.
      const score = (isVisible ? 100 : 0) + (sameFace ? 20 : 0) + (polyGrip[matchedPoly] === grip ? 10 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestSticker = s;
        bestPoly = matchedPoly;
      }
    }

    if (bestSticker < 0) return null;
    return { sticker: bestSticker, polyIndex: bestPoly };
  }

  /**
   * Queues a smooth twist animation. Unless `skipStateUpdate` is true, updates logical
   * `PuzzleState` immediately while visual animation smoothly interpolates pre->post colors.
   */
  enqueueTwist(
    grip: number,
    dir: number,
    sliceMask: number,
    options: { skipStateUpdate?: boolean; preColors?: Int32Array; durationMs?: number; onComplete?: () => void } = {},
  ): boolean {
    if (!this.def || !this.state) return false;
    const normalizedMask = sliceMask === 0 ? 1 : sliceMask;
    if (!this.def.isValidTwist(grip, normalizedMask)) return false;

    const preColors = options.preColors
      ? new Int32Array(options.preColors)
      : this.twistQueue.length > 0
        ? new Int32Array(this.twistQueue[this.twistQueue.length - 1].postColors)
        : this.state.getStickers();

    if (!options.skipStateUpdate) {
      const ok = this.state.move(grip, dir, normalizedMask);
      if (!ok) return false;
    }

    const postColors = this.state.getStickers();
    this.dragPreview = null;
    this.twistQueue.push({
      grip,
      dir,
      sliceMask: normalizedMask,
      preColors,
      postColors,
      progress: 0,
      durationMs: options.durationMs ?? ANIM_DURATION_MS[this.animSpeed],
      onComplete: options.onComplete,
    });

    this.colorsDirty = true;
    this.flagsDirty = true;
    this.diffDirty = this.activeDiff !== null;
    return true;
  }

  /**
   * Applies an incremental 3D orbit rotation in screen space (left-drag on blank space).
   */
  applyViewRotation3D(dxRad: number, dyRad: number): void {
    this.viewTween = null;
    this.resetTween = null;
    if (Math.abs(dxRad) > 1e-8) {
      const rxz = makeRowRotMat4(0, 2, dxRad);
      mulMat4(this.view4d, rxz, this.view4d);
    }
    if (Math.abs(dyRad) > 1e-8) {
      const ryz = makeRowRotMat4(1, 2, -dyRad);
      mulMat4(this.view4d, ryz, this.view4d);
    }
    gramSchmidt4(this.view4d, this.view4d);
    this.frameCacheDirty = true;
    this.diffDirty = this.activeDiff !== null;
    this.updateHoverArrow();
    this.onViewChange?.();
  }

  /**
   * Applies an incremental 4D rotation in screen-aligned XW/YW planes (right-drag or Shift+drag).
   */
  applyViewRotation4D(dxRad: number, dyRad: number): void {
    this.viewTween = null;
    this.resetTween = null;
    if (Math.abs(dxRad) > 1e-8) {
      const rxw = makeRowRotMat4(0, 3, dxRad);
      mulMat4(this.view4d, rxw, this.view4d);
    }
    if (Math.abs(dyRad) > 1e-8) {
      const ryw = makeRowRotMat4(1, 3, -dyRad);
      mulMat4(this.view4d, ryw, this.view4d);
    }
    gramSchmidt4(this.view4d, this.view4d);
    this.frameCacheDirty = true;
    this.diffDirty = this.activeDiff !== null;
    this.updateHoverArrow();
    this.onViewChange?.();
  }

  /**
   * Smoothly rotates the given face/cell to the center (-W) axis via minimal geodesic 4D rotation.
   */
  rotateFaceToCenter(faceIndex: number, durationMs = 460): void {
    if (!this.def || faceIndex < 0 || faceIndex >= this.def.nFaces) return;
    this.resetTween = null;

    const f4 = faceIndex * 4;
    const fc = this.def.faceCenters;
    const viewPos = new Float64Array(4);
    mulVec4Mat4(fc, this.view4d, viewPos, f4, 0);

    this.viewTween = {
      startView: new Float64Array(this.view4d),
      targetFaceViewPos: [viewPos[0], viewPos[1], viewPos[2], viewPos[3]],
      elapsedMs: 0,
      durationMs,
    };
  }

  /**
   * Smoothly rotates the outer (+W, currently culled) cell into the center (-W) position.
   */
  bringOuterCellToCenter(): number {
    if (!this.def) return -1;
    let bestFace = -1;
    let maxW = -Infinity;
    const fc = this.def.faceCenters;
    const out = new Float64Array(4);
    for (let f = 0; f < this.def.nFaces; f++) {
      mulVec4Mat4(fc, this.view4d, out, f * 4, 0);
      if (out[3] > maxW) {
        maxW = out[3];
        bestFace = f;
      }
    }
    if (bestFace !== -1) {
      this.rotateFaceToCenter(bestFace);
    }
    return bestFace;
  }

  /**
   * Smoothly resets 3D/4D view angle and zoom without modifying puzzle state.
   */
  resetView(durationMs = 420): void {
    this.viewTween = null;
    this.resetTween = {
      startView: new Float64Array(this.view4d),
      targetView: new Float64Array(NICE_VIEW_MAT4),
      startCamDist: this.cameraDist,
      targetCamDist: this.baseCameraDist,
      elapsedMs: 0,
      durationMs,
    };
  }

  /**
   * Zooms camera distance smoothly by `factor` (e.g. > 1 zooms out, < 1 zooms in).
   */
  zoomBy(factor: number): void {
    this.resetTween = null;
    this.cameraDist = Math.max(this.minCameraDist, Math.min(this.maxCameraDist, this.cameraDist * factor));
    this.zoomFactor = this.baseCameraDist > 1e-4 ? this.cameraDist / this.baseCameraDist : 1.0;
    this.updateCameraTransform();
  }

  /**
   * Returns the face index currently closest to the center (-W) axis.
   */
  getCenterFaceIndex(): number {
    if (!this.def) return -1;
    let best = 0;
    let minW = Infinity;
    const fc = this.def.faceCenters;
    const out = new Float64Array(4);
    for (let f = 0; f < this.def.nFaces; f++) {
      mulVec4Mat4(fc, this.view4d, out, f * 4, 0);
      if (out[3] < minW) {
        minW = out[3];
        best = f;
      }
    }
    return best;
  }

  /**
   * Returns screen & visibility status for every cell/face (used by the 8-cell navigator).
   */
  getCellScreenStates(): CellScreenState[] {
    if (!this.def) return [];
    const def = this.def;
    const fc = def.faceCenters;
    const out = new Float64Array(4);
    const rotScale = scaleMat4(this.view4d, 1 / def.circumRadius);
    const eyeW = this.eyeW;
    const vp = new THREE.Matrix4().multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse,
    );
    const tmpV = new THREE.Vector3();

    const centerFace = this.getCenterFaceIndex();
    const states: CellScreenState[] = new Array(def.nFaces);

    for (let f = 0; f < def.nFaces; f++) {
      mulVec4Mat4(fc, rotScale, out, f * 4, 0);
      const nOut = new Float64Array(4);
      mulVec4Mat4(def.data.faceNormals, rotScale, nOut, f * 4, 0);
      const facing =
        -out[0] * nOut[0] +
        -out[1] * nOut[1] +
        -out[2] * nOut[2] +
        (eyeW - out[3]) * nOut[3];

      const wDist = Math.max(0.05, eyeW - out[3]);
      const pScale = eyeW / wDist;
      tmpV.set(out[0] * pScale, out[1] * pScale, out[2] * pScale).applyMatrix4(vp);
      const screenX = (tmpV.x * 0.5 + 0.5) * this.width;
      const screenY = (-tmpV.y * 0.5 + 0.5) * this.height;

      const c = this.faceColors[f] ?? [0.8, 0.8, 0.8];
      const colorHex = `#${Math.round(c[0] * 255).toString(16).padStart(2, '0')}${Math.round(c[1] * 255).toString(16).padStart(2, '0')}${Math.round(c[2] * 255).toString(16).padStart(2, '0')}`;

      states[f] = {
        faceIndex: f,
        viewCenter: [out[0], out[1], out[2], out[3]],
        w: out[3],
        status: facing <= 0 ? 'culled' : f === centerFace ? 'center' : 'visible',
        screenX,
        screenY,
        colorHex,
      };
    }

    return states;
  }

  /**
   * Projects a 3D world point to viewport-local CSS pixels (accounting for viewOffset).
   */
  projectWorldToScreen(pos3: [number, number, number]): { x: number; y: number } {
    const v = new THREE.Vector3(pos3[0], pos3[1], pos3[2]);
    v.project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.width,
      y: (-v.y * 0.5 + 0.5) * this.height,
    };
  }

  private getCachedFrame(): ProjectedFrame | null {
    if (!this.def) return null;
    if (this.frameCacheDirty || !this.frameCache) {
      this.frameCache = this.def.computeFrame({
        viewMat: this.view4d,
        faceShrink: this.faceShrink,
        stickerShrink: this.stickerShrink,
        eyeW: this.eyeW,
      });
      this.frameCacheDirty = false;
    }
    return this.frameCache;
  }

  /**
   * Picks the closest visible (and non-filtered-out) sticker polygon under client coordinates.
   */
  pickSticker(clientX: number, clientY: number): PickResult | null {
    if (!this.def || this.twistQueue.length > 0) return null;
    const frame = this.getCachedFrame();
    if (!frame) return null;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    if (px < 0 || py < 0 || px > rect.width || py > rect.height) return null;

    const scaleX = this.width / Math.max(1, rect.width);
    const scaleY = this.height / Math.max(1, rect.height);
    const sx = px * scaleX;
    const sy = py * scaleY;

    const def = this.def;
    const vp = new THREE.Matrix4().multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse,
    );
    const e = vp.elements;

    const verts3 = frame.verts;
    const nVerts = def.nVerts;
    const screenX = new Float32Array(nVerts);
    const screenY = new Float32Array(nVerts);
    const ndcZ = new Float32Array(nVerts);
    const halfW = this.width * 0.5;
    const halfH = this.height * 0.5;

    for (let i = 0; i < nVerts; i++) {
      const i3 = i * 3;
      const x = verts3[i3];
      const y = verts3[i3 + 1];
      const z = verts3[i3 + 2];
      const cw = e[3] * x + e[7] * y + e[11] * z + e[15];
      if (cw <= 1e-4) {
        ndcZ[i] = 999;
        continue;
      }
      const invW = 1 / cw;
      const nx = (e[0] * x + e[4] * y + e[8] * z + e[12]) * invW;
      const ny = (e[1] * x + e[5] * y + e[9] * z + e[13]) * invW;
      const nz = (e[2] * x + e[6] * y + e[10] * z + e[14]) * invW;
      screenX[i] = (nx + 1) * halfW;
      screenY[i] = (1 - ny) * halfH;
      ndcZ[i] = nz;
    }

    const { stickerPolyStart, polyVertStart, polyVerts, polyGrip, orders } = def.data;
    let best: PickResult | null = null;
    let bestZ = Infinity;

    const visList = frame.visibleStickerList;
    for (let vi = 0; vi < visList.length; vi++) {
      const s = visList[vi];
      if (this.filteredStickers && this.filteredStickers[s] === 0) continue;

      const pStart = stickerPolyStart[s];
      const pEnd = stickerPolyStart[s + 1];
      for (let p = pStart; p < pEnd; p++) {
        const vStart = polyVertStart[p];
        const vEnd = polyVertStart[p + 1];
        const len = vEnd - vStart;
        if (len < 3) continue;

        const i0 = polyVerts[vStart];
        const z0 = ndcZ[i0];
        if (z0 > 2) continue;
        const ax = screenX[i0];
        const ay = screenY[i0];

        for (let k = 1; k < len - 1; k++) {
          const i1 = polyVerts[vStart + k];
          const i2 = polyVerts[vStart + k + 1];
          const z1 = ndcZ[i1];
          const z2 = ndcZ[i2];
          if (z1 > 2 || z2 > 2) continue;

          if (pointInTriangle2D(sx, sy, ax, ay, screenX[i1], screenY[i1], screenX[i2], screenY[i2])) {
            const avgZ = (z0 + z1 + z2) / 3;
            if (avgZ < bestZ) {
              bestZ = avgZ;
              const grip = polyGrip[p];
              best = {
                sticker: s,
                polyIndex: p,
                grip,
                cubie: def.stickerToDenseCubie[s],
                face: def.sticker2face[s],
                depthNdc: avgZ,
                twistable: grip >= 0 && grip < def.nGrips && orders[grip] >= 2,
              };
            }
          }
        }
      }
    }

    return best;
  }

  private updateHoverArrow(): void {
    if (!this.def || this.twistQueue.length > 0) {
      this.twistArrow.hide();
      return;
    }

    if (this.dragPreview && this.hoveredSticker >= 0) {
      this.twistArrow.update(
        this.def,
        this.dragPreview.grip,
        this.hoveredSticker,
        this.hoveredPoly,
        this.getProjectionParams(),
        {
          dirSign: this.dragPreview.dir >= 0 ? 1 : -1,
          isDragging: true,
          isDark: this.theme === 'dark',
          cameraPos: this.camera.position,
        },
      );
      return;
    }

    if (this.forcedTwistTarget) {
      const anchor = this.findAnchorStickerForGrip(
        this.forcedTwistTarget.grip,
        this.forcedTwistTarget.sliceMask,
      );
      if (anchor) {
        this.twistArrow.update(
          this.def,
          this.forcedTwistTarget.grip,
          anchor.sticker,
          anchor.polyIndex,
          this.getProjectionParams(),
          {
            dirSign: this.forcedTwistTarget.dir,
            isDragging: true,
            isDark: this.theme === 'dark',
            cameraPos: this.camera.position,
          },
        );
        return;
      }
    }

    if (this.selectedTouchTarget) {
      this.twistArrow.update(
        this.def,
        this.selectedTouchTarget.grip,
        this.selectedTouchTarget.sticker,
        this.selectedTouchTarget.polyIndex,
        this.getProjectionParams(),
        {
          dirSign: 1,
          isDragging: false,
          isDark: this.theme === 'dark',
          cameraPos: this.camera.position,
        },
      );
      return;
    }

    if (this.hoveredSticker >= 0 && this.hoveredPoly >= 0) {
      const grip = this.def.getGripForPolygon(this.hoveredPoly);
      if (grip >= 0 && this.def.orders[grip] >= 2) {
        this.twistArrow.update(
          this.def,
          grip,
          this.hoveredSticker,
          this.hoveredPoly,
          this.getProjectionParams(),
          {
            dirSign: 1,
            isDragging: false,
            isDark: this.theme === 'dark',
            cameraPos: this.camera.position,
          },
        );
        return;
      }
    }

    this.twistArrow.hide();
  }

  private syncUniforms(): void {
    if (!this.def || !this.shaderBundle) return;
    const u = this.shaderBundle.uniforms;

    scaleMat4(this.view4d, 1 / this.def.circumRadius, this.scratchRotScale);
    uploadRowMat4(u.uView4d.value, this.scratchRotScale);

    if (this.twistQueue.length > 0) {
      const active = this.twistQueue[0];
      const eased = easeInOutCubic(Math.min(1, active.progress));
      const order = this.def.orders[active.grip];
      computeGripTwistMat(
        this.def.data.gripMatsFlat,
        active.grip,
        order,
        active.dir,
        eased,
        this.scratchTwistMat,
      );
      uploadRowMat4(u.uTwistMat.value, this.scratchTwistMat);
    } else if (this.dragPreview) {
      const order = this.def.orders[this.dragPreview.grip];
      computeGripTwistMat(
        this.def.data.gripMatsFlat,
        this.dragPreview.grip,
        order,
        this.dragPreview.dir,
        this.dragPreview.frac,
        this.scratchTwistMat,
      );
      uploadRowMat4(u.uTwistMat.value, this.scratchTwistMat);
    } else {
      uploadRowMat4(u.uTwistMat.value, this.identityTwistMat);
    }

    u.uTime.value = this.elapsedSec;
  }

  private flushTextures(): void {
    if (!this.def || !this.state || !this.shaderBundle) return;
    const def = this.def;
    const bundle = this.shaderBundle;
    const nStickers = def.nStickers;

    const activeColors =
      this.twistQueue.length > 0 ? this.twistQueue[0].preColors : this.state.stickers;

    if (this.colorsDirty) {
      const data = bundle.stickerTexData;
      for (let s = 0; s < nStickers; s++) {
        const colorIdx = activeColors[s];
        const rgb = this.faceColors[colorIdx] ?? [0.85, 0.85, 0.85];
        const o = s * 4;
        data[o] = Math.max(0, Math.min(255, Math.round(rgb[0] * 255)));
        data[o + 1] = Math.max(0, Math.min(255, Math.round(rgb[1] * 255)));
        data[o + 2] = Math.max(0, Math.min(255, Math.round(rgb[2] * 255)));
        data[o + 3] = 255;
      }
      bundle.stickerTex.needsUpdate = true;
      this.colorsDirty = false;
      // Symbol index in flagTex B channel also depends on activeColors!
      this.flagsDirty = true;
    }

    if (this.flagsDirty) {
      const data = bundle.flagTexData;
      const activeTwist =
        this.twistQueue.length > 0
          ? this.twistQueue[0]
          : this.dragPreview;

      const sliceMaskArr = activeTwist
        ? def.getGripSliceMask(activeTwist.grip, activeTwist.sliceMask)
        : null;

      const activeHighlightSticker =
        this.selectedTouchTarget?.sticker ?? this.hoveredSticker;
      const hasHover = activeHighlightSticker >= 0;
      const hasPulse = this.pulsingCubies.size > 0;

      for (let s = 0; s < nStickers; s++) {
        const o = s * 4;
        const cubie = def.stickerToDenseCubie[s];

        // R: inTwistSlice
        data[o] = sliceMaskArr && sliceMaskArr[s] === 1 ? 255 : 0;

        // G: highlight / hover / pulse / dim
        let hl = FLAG_HIGHLIGHT.normal;
        const customHl = this.highlightedStickers.get(s);
        if (customHl !== undefined) {
          hl = customHl;
        } else if (hasPulse && this.pulsingCubies.has(cubie)) {
          hl = FLAG_HIGHLIGHT.pulse;
        } else if (s === activeHighlightSticker) {
          hl = FLAG_HIGHLIGHT.hovered;
        } else if (hasHover || hasPulse) {
          hl = FLAG_HIGHLIGHT.dimmed;
        }
        data[o + 1] = hl;

        // B: symbol atlas index tracks the sticker's CURRENT color.
        data[o + 2] = activeColors[s] % 16;

        // A: filter visibility mask
        let alpha = FLAG_ALPHA_OPAQUE;
        if (this.filteredStickers && this.filteredStickers[s] === 0) {
          alpha = FLAG_ALPHA_GHOST;
        }
        if (hasPulse && !this.pulsingCubies.has(cubie)) {
          alpha = Math.min(alpha, FLAG_ALPHA_GHOST + 24);
        }
        data[o + 3] = alpha;
      }

      bundle.flagTex.needsUpdate = true;
      this.flagsDirty = false;
    }

    if (this.twistQueue.length > 0 && this.activeDiff) {
      this.diffDirty = true;
    }
    if (this.diffDirty && this.activeDiff) {
      this.cycleArrows.update(def, this.activeDiff, this.getProjectionParams());
      this.diffDirty = false;
    }
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const dtMs = Math.min(64, Math.max(0, nowMs - this.lastTimeMs));
      this.lastTimeMs = nowMs;
      this.elapsedSec += dtMs * 0.001;

      this.stepAnimations(dtMs);
      this.syncUniforms();
      this.flushTextures();
      this.renderer.render(this.scene, this.camera);

      // Periodic lightweight stats callback (every ~400ms, never per-frame React state).
      if (this.onStats) {
        this.fpsAccum += dtMs;
        this.fpsFrames++;
        if (nowMs - this.lastStatsTimeMs >= 400) {
          const fps = this.fpsAccum > 0 ? Math.round((this.fpsFrames * 1000) / this.fpsAccum) : 0;
          this.onStats({ fps, queuedMoves: this.twistQueue.length });
          this.fpsAccum = 0;
          this.fpsFrames = 0;
          this.lastStatsTimeMs = nowMs;
        }
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stepAnimations(dtMs: number): void {
    // 1. Smooth sidebar & bottom-sheet camera offset interpolation.
    let offsetChanged = false;
    if (Math.abs(this.currentSidebarOffset - this.targetSidebarOffset) > 0.25) {
      const k = 1 - Math.exp(-dtMs * 0.014);
      this.currentSidebarOffset += (this.targetSidebarOffset - this.currentSidebarOffset) * k;
      offsetChanged = true;
    } else if (this.currentSidebarOffset !== this.targetSidebarOffset) {
      this.currentSidebarOffset = this.targetSidebarOffset;
      offsetChanged = true;
    }

    if (Math.abs(this.currentBottomOffset - this.targetBottomOffset) > 0.25) {
      const k = 1 - Math.exp(-dtMs * 0.014);
      this.currentBottomOffset += (this.targetBottomOffset - this.currentBottomOffset) * k;
      offsetChanged = true;
    } else if (this.currentBottomOffset !== this.targetBottomOffset) {
      this.currentBottomOffset = this.targetBottomOffset;
      offsetChanged = true;
    }

    if (offsetChanged) {
      this.applySidebarViewOffset();
    }

    // 2. Smooth 4D view tween (rotateFaceToCenter).
    if (this.viewTween) {
      this.viewTween.elapsedMs += dtMs;
      const rawT = Math.min(1, this.viewTween.elapsedMs / this.viewTween.durationMs);
      const t = easeInOutCubic(rawT);
      const stepMat = makeRotationToCenter(this.viewTween.targetFaceViewPos, t);
      mulMat4(this.viewTween.startView, stepMat, this.view4d);
      gramSchmidt4(this.view4d, this.view4d);
      this.frameCacheDirty = true;
      this.diffDirty = this.activeDiff !== null;
      this.updateHoverArrow();
      this.onViewChange?.();
      if (rawT >= 1) {
        this.viewTween = null;
      }
    }

    // 3. Smooth reset view tween.
    if (this.resetTween) {
      this.resetTween.elapsedMs += dtMs;
      const rawT = Math.min(1, this.resetTween.elapsedMs / this.resetTween.durationMs);
      const t = easeInOutCubic(rawT);
      const interp = new Float64Array(16);
      for (let i = 0; i < 16; i++) {
        interp[i] =
          this.resetTween.startView[i] +
          (this.resetTween.targetView[i] - this.resetTween.startView[i]) * t;
      }
      gramSchmidt4(interp, this.view4d);
      this.cameraDist =
        this.resetTween.startCamDist +
        (this.resetTween.targetCamDist - this.resetTween.startCamDist) * t;
      this.zoomFactor = this.baseCameraDist > 1e-4 ? this.cameraDist / this.baseCameraDist : 1.0;
      this.updateCameraTransform();
      this.frameCacheDirty = true;
      this.diffDirty = this.activeDiff !== null;
      this.onViewChange?.();
      if (rawT >= 1) {
        this.view4d.set(this.resetTween.targetView);
        this.zoomFactor = 1.0;
        this.resetTween = null;
      }
    }

    // 4. Twist animation queue.
    if (this.twistQueue.length > 0) {
      const current = this.twistQueue[0];
      current.progress += dtMs / current.durationMs;
      if (current.progress >= 1) {
        const finished = this.twistQueue.shift()!;
        this.colorsDirty = true;
        this.flagsDirty = true;
        this.diffDirty = this.activeDiff !== null;
        this.onMoveComplete?.({
          grip: finished.grip,
          dir: finished.dir,
          sliceMask: finished.sliceMask,
        });
        finished.onComplete?.();
        if (this.twistQueue.length === 0) {
          this.updateHoverArrow();
        }
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();
    this.clearPuzzleMeshes();
    this.twistArrow.dispose();
    this.cycleArrows.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
