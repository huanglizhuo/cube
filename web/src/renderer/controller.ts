/**
 * CubeController: unified Pointer Events interaction layer for CubeScene.
 *
 * - Blank-space left-drag / 1-finger drag: 3D orbit with smooth inertia
 * - Blank-space right-drag / Shift+left-drag: 4D rotation (XW/YW planes)
 * - Wheel / 2-finger pinch: smooth zoom
 * - Hover picking: highlights sticker & displays TwistArrowOverlay
 * - Click-to-twist: left-click (+1), right-click (-1); non-twistable fires callback
 * - Drag-to-twist: drag > 16px on twistable sticker shows directional preview;
 *   releasing > 16px commits twist; dragging back < 12px or pressing Escape cancels.
 */
import type { CubeScene, PickResult, TouchSelectionTarget } from './cubeScene';
import { computeTwistAnchorAndTangent3D, resolveDragTwist } from './overlays';

export interface CubeControllerOptions {
  /** Active slice mask (bitmask, e.g. 1 = outer slice, 2 = second slice). */
  getSliceMask?: () => number;
  /** Called after a move is committed via click or drag-to-twist. */
  onTwistCommitted?: (grip: number, dir: number, sliceMask: number) => void;
  /** Called when user clicks a sticker whose grip cannot twist (e.g. center piece). */
  onNonTwistableClick?: (clientX: number, clientY: number, grip: number, sticker: number) => void;
  /** Called on hover changes (for cursor/tooltip updates). */
  onHoverChange?: (pick: PickResult | null) => void;
  /** Called when two-step touch sticker selection changes (null when cleared). */
  onTouchSelect?: (target: TouchSelectionTarget | null) => void;
  /** Interaction lock (e.g. during guided tutorials). */
  isTwistAllowed?: (pick: PickResult, dir: number, sliceMask: number) => boolean;
}

type DragMode = 'none' | 'orbit3d' | 'rotate4d' | 'twist-pending' | 'twist-drag';

const CLICK_MOVE_TOLERANCE_PX = 6;
const DRAG_TWIST_COMMIT_PX = 16;
const DRAG_TWIST_CANCEL_PX = 12;

export class CubeController {
  private readonly scene: CubeScene;
  private readonly el: HTMLCanvasElement;
  private readonly opts: CubeControllerOptions;

  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;
  private lastTwoCenter: { x: number; y: number } | null = null;

  private dragMode: DragMode = 'none';
  private activePointerId = -1;
  private downPointerType = 'mouse';
  private downButton = 0;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;
  private downPick: PickResult | null = null;
  private dragTangent2D = { x: 1, y: 0 };
  private dragDir: 1 | -1 = 1;
  private dragValid = false;

  // Smooth 3D inertia velocity (radians per frame scaled by dt).
  private velX = 0;
  private velY = 0;
  private inertiaRafId: number | null = null;
  private lastInertiaTime = 0;
  private disposed = false;

  constructor(scene: CubeScene, options: CubeControllerOptions = {}) {
    this.scene = scene;
    this.el = scene.domElement;
    this.opts = options;

    this.el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.el.addEventListener('pointerleave', this.onPointerLeave);
    this.el.addEventListener('wheel', this.onWheel, { passive: false });
    this.el.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
  }

  private getSliceMask(): number {
    return this.opts.getSliceMask?.() ?? 1;
  }

  private clearTouchSelection(): void {
    if (this.scene.getSelectedTouchTarget() !== null) {
      this.scene.setSelectedTouchTarget(null);
      this.opts.onTouchSelect?.(null);
    }
  }

  private cancelDrag(): void {
    this.dragMode = 'none';
    this.activePointerId = -1;
    this.downPick = null;
    this.dragValid = false;
    this.scene.setDragPreview(null);
    this.el.style.cursor = 'grab';
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      if (this.dragMode === 'twist-pending' || this.dragMode === 'twist-drag') {
        this.cancelDrag();
      }
      this.clearTouchSelection();
    }
  };

  private stopInertia(): void {
    this.velX = 0;
    this.velY = 0;
    if (this.inertiaRafId !== null) {
      cancelAnimationFrame(this.inertiaRafId);
      this.inertiaRafId = null;
    }
  }

  private startInertia(): void {
    if (this.inertiaRafId !== null) return;
    this.lastInertiaTime = performance.now();
    const step = (now: number) => {
      if (this.disposed || this.dragMode !== 'none') {
        this.inertiaRafId = null;
        return;
      }
      const dt = Math.min(48, Math.max(1, now - this.lastInertiaTime));
      this.lastInertiaTime = now;
      const damp = Math.exp(-dt * 0.0085);
      this.velX *= damp;
      this.velY *= damp;
      if (Math.abs(this.velX) < 1e-4 && Math.abs(this.velY) < 1e-4) {
        this.velX = 0;
        this.velY = 0;
        this.inertiaRafId = null;
        return;
      }
      this.scene.applyViewRotation3D(this.velX * (dt / 16.67), this.velY * (dt / 16.67));
      this.inertiaRafId = requestAnimationFrame(step);
    };
    this.inertiaRafId = requestAnimationFrame(step);
  }

  private computeScreenTangent(pick: PickResult): { x: number; y: number; ok: boolean } {
    const def = this.scene.getPuzzleDef();
    if (!def) return { x: 1, y: 0, ok: false };
    const { anchor, tangent, valid } = computeTwistAnchorAndTangent3D(
      def,
      pick.grip,
      pick.sticker,
      pick.polyIndex,
      this.scene.getProjectionParams(),
    );
    if (!valid) return { x: 1, y: 0, ok: false };
    const s0 = this.scene.projectWorldToScreen(anchor);
    const s1 = this.scene.projectWorldToScreen([
      anchor[0] + tangent[0] * 0.25,
      anchor[1] + tangent[1] * 0.25,
      anchor[2] + tangent[2] * 0.25,
    ]);
    const dx = s1.x - s0.x;
    const dy = s1.y - s0.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return { x: 1, y: 0, ok: false };
    return { x: dx / len, y: dy / len, ok: true };
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support.
    }

    // Two-finger parallel drag (4D rotation) + pinch (zoom) overrides single-pointer drag.
    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      this.lastTwoCenter = {
        x: (pts[0].x + pts[1].x) * 0.5,
        y: (pts[0].y + pts[1].y) * 0.5,
      };
      this.stopInertia();
      this.cancelDrag();
      return;
    }

    if (this.activePointers.size > 2) {
      return;
    }

    this.stopInertia();
    this.activePointerId = e.pointerId;
    this.downPointerType = e.pointerType || 'mouse';
    this.downButton = e.button;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    const pick = this.scene.pickSticker(e.clientX, e.clientY);
    this.downPick = pick;

    // Right-drag or Shift+left-drag on blank space rotates 4D.
    if (e.button === 2 || (e.button === 0 && e.shiftKey)) {
      if (!pick || e.shiftKey) {
        this.dragMode = 'rotate4d';
        this.el.style.cursor = 'grabbing';
        return;
      }
    }

    if (pick && pick.twistable && e.button === 0) {
      const tan = this.computeScreenTangent(pick);
      this.dragTangent2D = { x: tan.x, y: tan.y };
      this.dragDir = 1;
      this.dragValid = false;
      this.dragMode = 'twist-pending';
      this.scene.setHoveredSticker(pick.sticker, pick.polyIndex);
      this.el.style.cursor = 'pointer';
      return;
    }

    if (pick && e.button === 2) {
      // Wait for pointerup to distinguish right-click twist vs right-drag 4D rotation.
      this.dragMode = 'twist-pending';
      return;
    }

    if (pick && !pick.twistable && e.button === 0) {
      // Allow clicking non-twistable sticker (to show bubble) or dragging to orbit.
      this.dragMode = 'twist-pending';
      return;
    }

    this.dragMode = 'orbit3d';
    this.el.style.cursor = 'grabbing';
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Two-finger parallel drag = 4D rotation AND pinch = zoom simultaneously.
    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const cx = (pts[0].x + pts[1].x) * 0.5;
      const cy = (pts[0].y + pts[1].y) * 0.5;

      if (this.lastTwoCenter) {
        const mdx = cx - this.lastTwoCenter.x;
        const mdy = cy - this.lastTwoCenter.y;
        if (Math.hypot(mdx, mdy) > 0.1) {
          const sens4d = 0.0062;
          this.scene.applyViewRotation4D(mdx * sens4d, mdy * sens4d);
        }
      }

      if (this.lastPinchDist > 8 && dist > 8) {
        const factor = this.lastPinchDist / dist;
        this.scene.zoomBy(factor);
      }

      this.lastTwoCenter = { x: cx, y: cy };
      this.lastPinchDist = dist;
      return;
    }

    // Pure hover state when not dragging (mouse / pen only — touch has no hover).
    if (this.dragMode === 'none') {
      if (e.pointerType === 'touch') return;
      const pick = this.scene.pickSticker(e.clientX, e.clientY);
      this.scene.setHoveredSticker(pick?.sticker ?? -1, pick?.polyIndex ?? -1);
      this.el.style.cursor = pick ? (pick.twistable ? 'pointer' : 'help') : 'grab';
      this.opts.onHoverChange?.(pick);
      return;
    }

    if (e.pointerId !== this.activePointerId) return;

    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    if (this.dragMode === 'orbit3d') {
      const sens = 0.0068;
      this.scene.applyViewRotation3D(dx * sens, dy * sens);
      this.velX = dx * sens;
      this.velY = dy * sens;
      return;
    }

    if (this.dragMode === 'rotate4d') {
      const sens = 0.0062;
      this.scene.applyViewRotation4D(dx * sens, dy * sens);
      return;
    }

    const totalDx = e.clientX - this.downX;
    const totalDy = e.clientY - this.downY;
    const totalDist = Math.hypot(totalDx, totalDy);

    // Non-twistable or right-drag on a sticker converts into smooth camera rotation.
    if (!this.downPick || !this.downPick.twistable || this.downButton === 2) {
      if (totalDist > CLICK_MOVE_TOLERANCE_PX) {
        this.dragMode = this.downButton === 2 ? 'rotate4d' : 'orbit3d';
        this.el.style.cursor = 'grabbing';
        this.scene.setDragPreview(null);
      }
      return;
    }

    // Drag-to-twist on a twistable sticker.
    const resolved = resolveDragTwist(
      { x: totalDx, y: totalDy },
      this.dragTangent2D,
      DRAG_TWIST_COMMIT_PX,
      DRAG_TWIST_CANCEL_PX,
    );

    if (resolved.status === 'cancel') {
      this.dragValid = false;
      this.dragMode = 'twist-pending';
      this.scene.setDragPreview(null);
      return;
    }

    if (resolved.status === 'pending') {
      this.dragValid = false;
      this.dragMode = 'twist-pending';
      this.scene.setDragPreview(null);
      return;
    }

    // Active drag-to-twist preview (> 16px) — clear any previous touch selection.
    if (this.downPointerType === 'touch') {
      this.clearTouchSelection();
    }
    this.dragMode = 'twist-drag';
    this.dragDir = resolved.dir;
    this.dragValid = true;
    this.scene.setDragPreview({
      grip: this.downPick.grip,
      dir: this.dragDir,
      sliceMask: this.getSliceMask(),
      frac: resolved.frac,
    });
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) {
      this.lastPinchDist = 0;
      this.lastTwoCenter = null;
    }
    if (e.pointerId !== this.activePointerId) return;

    const totalDist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
    const pick = this.downPick;
    const mode = this.dragMode;
    const button = this.downButton;
    const pointerType = this.downPointerType;
    const dragDir = this.dragDir;
    const dragValid = this.dragValid;

    this.dragMode = 'none';
    this.activePointerId = -1;
    this.downPick = null;
    this.dragValid = false;
    this.scene.setDragPreview(null);
    this.el.style.cursor = 'grab';

    if (mode === 'orbit3d') {
      if (pointerType === 'touch' && totalDist <= DRAG_TWIST_COMMIT_PX) {
        this.clearTouchSelection();
      } else {
        this.startInertia();
      }
      return;
    }

    if (mode === 'twist-drag') {
      if (pick && pick.twistable && dragValid) {
        this.clearTouchSelection();
        this.tryCommitTwist(pick, dragDir);
      }
      return;
    }

    if (mode === 'twist-pending') {
      const tapTolerance = pointerType === 'touch' ? DRAG_TWIST_COMMIT_PX : CLICK_MOVE_TOLERANCE_PX;
      if (pick && totalDist <= tapTolerance) {
        if (!pick.twistable) {
          this.clearTouchSelection();
          this.opts.onNonTwistableClick?.(e.clientX, e.clientY, pick.grip, pick.sticker);
          return;
        }
        if (pointerType === 'touch') {
          // Two-step anti-misclick: select sticker and show arrow + confirmation bar.
          const target: TouchSelectionTarget = {
            sticker: pick.sticker,
            polyIndex: pick.polyIndex,
            grip: pick.grip,
            sliceMask: this.getSliceMask(),
            face: pick.face,
          };
          this.scene.setHoveredSticker(pick.sticker, pick.polyIndex);
          this.scene.setSelectedTouchTarget(target);
          this.opts.onTouchSelect?.(target);
          return;
        }
        const dir = button === 2 ? -1 : 1;
        this.tryCommitTwist(pick, dir);
      }
    }
  };

  private tryCommitTwist(pick: PickResult, dir: number): void {
    const sliceMask = this.getSliceMask();
    if (this.opts.isTwistAllowed && !this.opts.isTwistAllowed(pick, dir, sliceMask)) {
      return;
    }
    const ok = this.scene.enqueueTwist(pick.grip, dir, sliceMask);
    if (ok) {
      this.opts.onTwistCommitted?.(pick.grip, dir, sliceMask);
    }
  }

  private onPointerLeave = (): void => {
    if (this.dragMode === 'none') {
      this.scene.setHoveredSticker(-1, -1);
      this.opts.onHoverChange?.(null);
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const factor = Math.exp(Math.max(-240, Math.min(240, e.deltaY)) * 0.0014);
    this.scene.zoomBy(factor);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopInertia();
    this.el.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.el.removeEventListener('pointerleave', this.onPointerLeave);
    this.el.removeEventListener('wheel', this.onWheel);
    this.el.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
