/**
 * Mutable puzzle state machine with undo/redo history, graded scramble,
 * solved detection, and undoable checkpoints/bookmarks (max 5).
 *
 * Zero DOM, React, or Three.js dependencies.
 */

import { invertMove, type Move, type PuzzleDef } from './puzzleDef';

export type ScrambleLevel = 'light' | 'medium' | 'full';

export const MAX_CHECKPOINTS = 5;

export const SCRAMBLE_MOVE_COUNTS: Readonly<Record<'light' | 'medium', number>> = {
  light: 3,
  medium: 10,
};

export interface Checkpoint {
  id: string;
  label: string;
  stickers: Int32Array;
  moveCount: number;
  createdAt: number;
}

type HistoryEntry =
  | { kind: 'move'; move: Move }
  | { kind: 'restore'; before: Int32Array; after: Int32Array; checkpointId: string };

export interface SerializedCheckpoint {
  id: string;
  label: string;
  stickers: number[];
  moveCount: number;
  createdAt: number;
}

export interface SerializedPuzzleState {
  stickers: number[];
  history: Array<
    | { kind: 'move'; move: Move }
    | { kind: 'restore'; before: number[]; after: number[]; checkpointId: string }
  >;
  historyIndex: number;
  checkpoints: SerializedCheckpoint[];
  scrambleMoves: Move[];
}

export class PuzzleState {
  readonly def: PuzzleDef;
  private _stickers: Int32Array;
  private entries: HistoryEntry[] = [];
  private cursor = 0; // index of next entry to write (number of applied entries)
  private checkpoints: Checkpoint[] = [];
  private scrambleMoves: Move[] = [];
  private checkpointSeq = 1;

  constructor(def: PuzzleDef, initialStickers?: ArrayLike<number>) {
    this.def = def;
    if (initialStickers) {
      if (initialStickers.length !== def.nStickers) {
        throw new RangeError(
          `Initial state length mismatch: ${initialStickers.length} vs ${def.nStickers}`,
        );
      }
      this._stickers = new Int32Array(initialStickers);
    } else {
      this._stickers = def.createSolvedState();
    }
  }

  /** Returns a copy of the current sticker colors array. */
  getStickers(): Int32Array {
    return new Int32Array(this._stickers);
  }

  /** Readonly view of current sticker colors (do not mutate). */
  get stickers(): Readonly<Int32Array> {
    return this._stickers;
  }

  /** Number of applied twist moves in the active undo history (excludes restore markers). */
  getMoveCount(): number {
    let count = 0;
    for (let i = 0; i < this.cursor; i++) {
      if (this.entries[i].kind === 'move') count++;
    }
    return count;
  }

  /** Applied twist moves in order up to the current cursor. */
  getMoves(): Move[] {
    const out: Move[] = [];
    for (let i = 0; i < this.cursor; i++) {
      const e = this.entries[i];
      if (e.kind === 'move') out.push({ ...e.move });
    }
    return out;
  }

  getHistoryIndex(): number {
    return this.cursor;
  }

  getHistoryLength(): number {
    return this.entries.length;
  }

  getScrambleMoves(): readonly Move[] {
    return this.scrambleMoves;
  }

  canUndo(): boolean {
    return this.cursor > 0;
  }

  canRedo(): boolean {
    return this.cursor < this.entries.length;
  }

  /**
   * Validates and applies a twist move. Truncates any redo branch.
   * Returns true if applied, false if invalid (e.g. non-twistable grip or empty sliceMask).
   */
  move(grip: number, dir: number, sliceMask: number): boolean {
    const normalizedMask = sliceMask === 0 ? 1 : sliceMask;
    if (!this.def.isValidTwist(grip, normalizedMask)) {
      return false;
    }
    const m: Move = { grip, dir, sliceMask: normalizedMask };
    this.def.applyTwistToState(this._stickers, m.grip, m.dir, m.sliceMask);
    this.entries.length = this.cursor;
    this.entries.push({ kind: 'move', move: m });
    this.cursor++;
    return true;
  }

  applyMove(m: Move): boolean {
    return this.move(m.grip, m.dir, m.sliceMask);
  }

  /**
   * Undoes the last action (either a twist move or a checkpoint restore).
   * Returns the undone entry's move if it was a twist, or null if it was a restore or nothing to undo.
   */
  undo(): { kind: 'move'; move: Move } | { kind: 'restore'; checkpointId: string } | null {
    if (!this.canUndo()) return null;
    this.cursor--;
    const entry = this.entries[this.cursor];
    if (entry.kind === 'move') {
      const inv = invertMove(entry.move);
      this.def.applyTwistToState(this._stickers, inv.grip, inv.dir, inv.sliceMask);
      return { kind: 'move', move: { ...entry.move } };
    } else {
      this._stickers.set(entry.before);
      return { kind: 'restore', checkpointId: entry.checkpointId };
    }
  }

  /**
   * Redoes the next undone action (either a twist move or a checkpoint restore).
   */
  redo(): { kind: 'move'; move: Move } | { kind: 'restore'; checkpointId: string } | null {
    if (!this.canRedo()) return null;
    const entry = this.entries[this.cursor];
    this.cursor++;
    if (entry.kind === 'move') {
      this.def.applyTwistToState(this._stickers, entry.move.grip, entry.move.dir, entry.move.sliceMask);
      return { kind: 'move', move: { ...entry.move } };
    } else {
      this._stickers.set(entry.after);
      return { kind: 'restore', checkpointId: entry.checkpointId };
    }
  }

  /** Resets to the solved state and clears active move history (keeps checkpoints). */
  reset(): void {
    this._stickers = this.def.createSolvedState();
    this.entries = [];
    this.cursor = 0;
    this.scrambleMoves = [];
  }

  /** Loads an arbitrary sticker array, optionally resetting history. */
  loadState(stickers: ArrayLike<number>, resetHistory = true): void {
    if (stickers.length !== this.def.nStickers) {
      throw new RangeError(
        `State length mismatch: ${stickers.length} vs ${this.def.nStickers}`,
      );
    }
    this._stickers = new Int32Array(stickers);
    if (resetHistory) {
      this.entries = [];
      this.cursor = 0;
      this.scrambleMoves = [];
    }
  }

  /**
   * Generates and applies a graded scramble from the solved state.
   * - light: 3 moves
   * - medium: 10 moves
   * - full: def.fullScramble moves
   * Resets user move history so moveCount tracks the player's solve.
   */
  scramble(level: ScrambleLevel, rng: () => number = Math.random): Move[] {
    const twistableGrips = this.def.getTwistableGrips();
    const count =
      level === 'light'
        ? SCRAMBLE_MOVE_COUNTS.light
        : level === 'medium'
          ? SCRAMBLE_MOVE_COUNTS.medium
          : this.def.fullScramble;

    this._stickers = this.def.createSolvedState();
    this.entries = [];
    this.cursor = 0;
    this.scrambleMoves = [];

    if (twistableGrips.length === 0 || count <= 0) {
      return [];
    }

    const moves: Move[] = [];
    for (let i = 0; i < count; i++) {
      let chosen: Move | null = null;
      for (let attempt = 0; attempt < 32; attempt++) {
        const grip = twistableGrips[Math.floor(rng() * twistableGrips.length)];
        const nSlices = this.def.getNumSlicesForGrip(grip);
        // Prefer single-slice twists from outer or second slice (matching classic MC4D feel)
        // or any slice for higher-order puzzles.
        const sliceIdx =
          level === 'full'
            ? Math.floor(rng() * Math.max(1, nSlices))
            : Math.floor(rng() * Math.max(1, Math.min(2, nSlices)));
        const sliceMask = 1 << sliceIdx;
        const dir = rng() < 0.5 ? 1 : -1;

        if (!this.def.isValidTwist(grip, sliceMask)) continue;

        const prev = moves[moves.length - 1];
        if (prev && prev.grip === grip && prev.sliceMask === sliceMask && prev.dir === -dir) {
          continue;
        }
        chosen = { grip, dir, sliceMask };
        break;
      }

      if (!chosen) {
        const fallbackGrip = twistableGrips[Math.floor(rng() * twistableGrips.length)];
        chosen = { grip: fallbackGrip, dir: rng() < 0.5 ? 1 : -1, sliceMask: 1 };
      }

      this.def.applyTwistToState(this._stickers, chosen.grip, chosen.dir, chosen.sliceMask);
      moves.push(chosen);
    }

    this.scrambleMoves = moves;
    return moves.map((m) => ({ ...m }));
  }

  /**
   * Solved check: every face has all its stickers sharing the same color.
   * Accepts globally rotated solved states as well as identity solved.
   */
  isSolved(): boolean {
    const faceColor = new Int32Array(this.def.nFaces).fill(-1);
    const s2f = this.def.sticker2face;
    const state = this._stickers;
    for (let s = 0; s < this.def.nStickers; s++) {
      const f = s2f[s];
      const c = state[s];
      if (faceColor[f] === -1) {
        faceColor[f] = c;
      } else if (faceColor[f] !== c) {
        return false;
      }
    }
    return true;
  }

  /**
   * Strict identity solved check: every sticker color matches its original face index.
   */
  isIdentitySolved(): boolean {
    const s2f = this.def.sticker2face;
    const state = this._stickers;
    for (let s = 0; s < this.def.nStickers; s++) {
      if (state[s] !== s2f[s]) return false;
    }
    return true;
  }

  // ---- Checkpoints / Bookmarks (max 5, undoable rollback) ----

  getCheckpoints(): readonly Checkpoint[] {
    return this.checkpoints;
  }

  saveCheckpoint(label?: string): Checkpoint | null {
    if (this.checkpoints.length >= MAX_CHECKPOINTS) {
      return null;
    }
    const id = `cp-${Date.now()}-${this.checkpointSeq++}`;
    const cp: Checkpoint = {
      id,
      label: label?.trim() || `Checkpoint ${this.checkpoints.length + 1}`,
      stickers: new Int32Array(this._stickers),
      moveCount: this.getMoveCount(),
      createdAt: Date.now(),
    };
    this.checkpoints.push(cp);
    return cp;
  }

  deleteCheckpoint(id: string): boolean {
    const idx = this.checkpoints.findIndex((c) => c.id === id);
    if (idx === -1) return false;
    this.checkpoints.splice(idx, 1);
    return true;
  }

  renameCheckpoint(id: string, label: string): boolean {
    const cp = this.checkpoints.find((c) => c.id === id);
    if (!cp) return false;
    cp.label = label.trim() || cp.label;
    return true;
  }

  /**
   * Restores a saved checkpoint as an undoable history entry.
   * Returns true if restored, false if checkpoint ID was not found.
   */
  restoreCheckpoint(id: string): boolean {
    const cp = this.checkpoints.find((c) => c.id === id);
    if (!cp) return false;

    const before = new Int32Array(this._stickers);
    const after = new Int32Array(cp.stickers);
    this._stickers.set(after);

    this.entries.length = this.cursor;
    this.entries.push({ kind: 'restore', before, after, checkpointId: cp.id });
    this.cursor++;
    return true;
  }

  serialize(): SerializedPuzzleState {
    return {
      stickers: Array.from(this._stickers),
      history: this.entries.map((e) =>
        e.kind === 'move'
          ? { kind: 'move', move: { ...e.move } }
          : {
              kind: 'restore',
              before: Array.from(e.before),
              after: Array.from(e.after),
              checkpointId: e.checkpointId,
            },
      ),
      historyIndex: this.cursor,
      checkpoints: this.checkpoints.map((cp) => ({
        id: cp.id,
        label: cp.label,
        stickers: Array.from(cp.stickers),
        moveCount: cp.moveCount,
        createdAt: cp.createdAt,
      })),
      scrambleMoves: this.scrambleMoves.map((m) => ({ ...m })),
    };
  }

  static deserialize(def: PuzzleDef, data: SerializedPuzzleState): PuzzleState {
    const ps = new PuzzleState(def, data.stickers);
    ps.entries = data.history.map((e) =>
      e.kind === 'move'
        ? { kind: 'move', move: { ...e.move } }
        : {
            kind: 'restore',
            before: new Int32Array(e.before),
            after: new Int32Array(e.after),
            checkpointId: e.checkpointId,
          },
    );
    ps.cursor = Math.max(0, Math.min(data.historyIndex, ps.entries.length));
    ps.checkpoints = data.checkpoints.slice(0, MAX_CHECKPOINTS).map((cp) => ({
      id: cp.id,
      label: cp.label,
      stickers: new Int32Array(cp.stickers),
      moveCount: cp.moveCount,
      createdAt: cp.createdAt,
    }));
    ps.scrambleMoves = (data.scrambleMoves ?? []).map((m) => ({ ...m }));
    return ps;
  }
}
