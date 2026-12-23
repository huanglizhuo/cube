import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  decodeShareHash,
  encodeShareHash,
  exportMc4dLog,
  parseMc4d,
  parseMc4dLog,
  PuzzleDef,
  PuzzleState,
  type Move,
} from '../engine';
import {
  buildPuzzleCatalog,
  type PuzzleIndexEntry,
} from '../data/puzzleCatalog';
import {
  clearFallbackStorage,
  loadPuzzleRecord,
} from '../storage/db';
import {
  getActivePuzzleDef,
  registerPuzzleDef,
  useAppStore,
} from '../store/useAppStore';

const PUZZLES_DIR = resolve(process.cwd(), 'public/puzzles');

function loadLocalPuzzleDef(file: string): PuzzleDef {
  const buf = readFileSync(resolve(PUZZLES_DIR, file));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return new PuzzleDef(parseMc4d(ab));
}

function loadPuzzleIndex(): PuzzleIndexEntry[] {
  const raw = readFileSync(resolve(PUZZLES_DIR, 'index.json'), 'utf8');
  return JSON.parse(raw) as PuzzleIndexEntry[];
}

function computeExpectedStickers(def: PuzzleDef, moves: readonly Move[]): number[] {
  const ps = new PuzzleState(def);
  for (const m of moves) {
    expect(ps.applyMove(m)).toBe(true);
  }
  return Array.from(ps.stickers);
}

describe('M9 Share Hash -> Replay -> TakeOver & .log Import/Export', () => {
  const index = loadPuzzleIndex();
  const catalog = buildPuzzleCatalog(index);
  const def2 = loadLocalPuzzleDef('4-3-3_2.mc4d');
  const def3 = loadLocalPuzzleDef('4-3-3_3.mc4d');

  beforeEach(async () => {
    clearFallbackStorage();
    registerPuzzleDef('4-3-3_2.mc4d', def2);
    registerPuzzleDef('4-3-3_3.mc4d', def3);

    // Ensure any previous replay state is cleanly cleared before resetting store.
    useAppStore.setState({
      catalog,
      mode: 'free',
      activeDrawer: 'none',
      macroDrawerOpen: false,
      shareModalOpen: false,
      replayActive: false,
      replayPuzzleFile: '',
      replayMoves: [],
      replayStep: 0,
      replayPlaying: false,
      replaySpeed: 1,
      replaySource: 'share',
      replayScrambleCount: undefined,
    });
    await useAppStore.getState().loadPuzzle('4-3-3_2.mc4d');
  });

  it('round-trips encodeShareHash -> decodeShareHash -> enterReplay -> setReplayStep -> takeOverFromReplay with exact sticker state', async () => {
    const g = def3.getTwistableGrips();
    const moves: Move[] = [
      { grip: g[0], dir: 1, sliceMask: 1 },
      { grip: g[1], dir: -1, sliceMask: 2 },
      { grip: g[2], dir: 1, sliceMask: 1 },
      { grip: g[3], dir: -1, sliceMask: 1 },
      { grip: g[4], dir: 1, sliceMask: 2 },
    ];

    const hash = encodeShareHash('4-3-3_3.mc4d', moves, 2);
    expect(hash.startsWith('#share=')).toBe(true);

    const decoded = decodeShareHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded!.puzzleFile).toBe('4-3-3_3.mc4d');
    expect(decoded!.scrambleCount).toBe(2);
    expect(decoded!.moves).toEqual(moves);

    // Enter replay at final step (simulating opening a #share= URL)
    const store = useAppStore.getState();
    await store.enterReplay(
      decoded!.puzzleFile,
      decoded!.moves,
      'share',
      decoded!.scrambleCount,
      decoded!.moves.length,
    );

    let s = useAppStore.getState();
    expect(s.replayActive).toBe(true);
    expect(s.replaySource).toBe('share');
    expect(s.replayStep).toBe(5);
    expect(s.moveCount).toBe(5);
    expect(s.activePuzzleFile).toBe('4-3-3_3.mc4d');
    expect(s.isSolved).toBe(false);

    // Clicking Play at final step restarts cleanly from step 0
    s.toggleReplayPlaying();
    s = useAppStore.getState();
    expect(s.replayStep).toBe(0);
    expect(s.replayPlaying).toBe(true);
    expect(s.isSolved).toBe(true);

    // Step forward once and scrub to step 3
    s.stepReplay(1);
    expect(useAppStore.getState().replayStep).toBe(1);
    expect(useAppStore.getState().moveCount).toBe(1);

    useAppStore.getState().setReplayStep(3);
    s = useAppStore.getState();
    expect(s.replayStep).toBe(3);
    expect(s.moveCount).toBe(3);
    expect(s.getCurrentHistoryMoves()).toEqual(moves.slice(0, 3));

    // Take over at step 3 into Free mode
    await useAppStore.getState().takeOverFromReplay();
    s = useAppStore.getState();
    expect(s.replayActive).toBe(false);
    expect(s.replayPlaying).toBe(false);
    expect(s.mode).toBe('free');
    expect(s.activePuzzleFile).toBe('4-3-3_3.mc4d');
    expect(s.moveCount).toBe(3);
    expect(s.canUndo).toBe(true);
    expect(s.getCurrentHistoryMoves()).toEqual(moves.slice(0, 3));

    // Verify exact sticker state persisted to storage matches replaying moves[0..3]
    const saved = await loadPuzzleRecord('4-3-3_3.mc4d');
    expect(saved).not.toBeNull();
    expect(saved!.state.stickers).toEqual(computeExpectedStickers(def3, moves.slice(0, 3)));
    expect(saved!.state.historyIndex).toBe(3);
    expect(getActivePuzzleDef()).toBe(def3);
  });

  it('restores prior Free-play state cleanly when exiting replay', async () => {
    const g2 = def2.getTwistableGrips();
    const initialMoves: Move[] = [
      { grip: g2[0], dir: 1, sliceMask: 1 },
      { grip: g2[1], dir: -1, sliceMask: 1 },
    ];
    await useAppStore.getState().importMovesAndPlay('4-3-3_2.mc4d', initialMoves);
    expect(useAppStore.getState().moveCount).toBe(2);

    const g3 = def3.getTwistableGrips();
    const replayMoves: Move[] = [
      { grip: g3[0], dir: 1, sliceMask: 1 },
      { grip: g3[2], dir: 1, sliceMask: 1 },
      { grip: g3[4], dir: -1, sliceMask: 1 },
    ];
    await useAppStore.getState().enterReplay('4-3-3_3.mc4d', replayMoves, 'log', undefined, 0);
    expect(useAppStore.getState().replayActive).toBe(true);
    expect(useAppStore.getState().activePuzzleFile).toBe('4-3-3_3.mc4d');

    useAppStore.getState().stepReplay(1);
    expect(useAppStore.getState().replayStep).toBe(1);

    await useAppStore.getState().exitReplay();
    const s = useAppStore.getState();
    expect(s.replayActive).toBe(false);
    expect(s.activePuzzleFile).toBe('4-3-3_2.mc4d');
    expect(s.moveCount).toBe(2);
    expect(s.getCurrentHistoryMoves()).toEqual(initialMoves);
  });

  it('round-trips exportMc4dLog -> parseMc4dLog -> importMovesAndPlay with exact matching puzzle state', async () => {
    const g = def3.getTwistableGrips();
    const moves: Move[] = [
      { grip: g[0], dir: 1, sliceMask: 1 },
      { grip: g[2], dir: -1, sliceMask: 1 },
      { grip: g[5], dir: 1, sliceMask: 2 },
      { grip: g[1], dir: -1, sliceMask: 1 },
    ];

    const logText = exportMc4dLog(def3, moves, 2);
    const parsed = parseMc4dLog(logText, index);
    expect(parsed.ok).toBe(true);
    expect(parsed.puzzleFile).toBe('4-3-3_3.mc4d');
    expect(parsed.scrambleCount).toBe(2);
    expect(parsed.moves).toEqual(moves);

    await useAppStore.getState().importMovesAndPlay(parsed.puzzleFile!, parsed.moves);

    const s = useAppStore.getState();
    expect(s.replayActive).toBe(false);
    expect(s.mode).toBe('free');
    expect(s.activePuzzleFile).toBe('4-3-3_3.mc4d');
    expect(s.moveCount).toBe(moves.length);
    expect(s.canUndo).toBe(true);
    expect(s.getCurrentHistoryMoves()).toEqual(moves);

    const saved = await loadPuzzleRecord('4-3-3_3.mc4d');
    expect(saved).not.toBeNull();
    expect(saved!.state.stickers).toEqual(computeExpectedStickers(def3, moves));
    expect(saved!.state.historyIndex).toBe(moves.length);
  });
});
