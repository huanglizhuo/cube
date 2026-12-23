import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createCustomMacro,
  invertTwistMoves,
  parseMc4d,
  PuzzleDef,
  PuzzleState,
  simplifyMoveSequence,
  type MacroDef,
} from '../engine';
import {
  clearFallbackStorage,
  loadCustomMacros,
  saveCustomMacros,
} from '../storage/db';
import {
  setupHelperAppendMove,
  setupHelperCancel,
  setupHelperLock,
  setupHelperPopMove,
  setupHelperStart,
  useAppStore,
} from '../store/useAppStore';

const PUZZLES_DIR = resolve(process.cwd(), 'public/puzzles');

function loadLocalPuzzleDef(file: string): PuzzleDef {
  const buf = readFileSync(resolve(PUZZLES_DIR, file));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return new PuzzleDef(parseMc4d(ab));
}

describe('custom macros IndexedDB persistence round-trip', () => {
  beforeEach(() => {
    clearFallbackStorage();
  });

  it('returns an empty list when no custom macros are stored', async () => {
    expect(await loadCustomMacros()).toEqual([]);
  });

  it('persists, reloads, filters, and deletes custom macros accurately', async () => {
    const def2 = loadLocalPuzzleDef('4-3-3_2.mc4d');
    const def3 = loadLocalPuzzleDef('4-3-3_3.mc4d');
    const g2 = def2.getTwistableGrips();
    const g3 = def3.getTwistableGrips();

    const m1: MacroDef = createCustomMacro('Corner Prep', '4-3-3_3.mc4d', [
      { grip: g3[0], dir: 1, sliceMask: 1 },
      { grip: g3[1], dir: -1, sliceMask: 2 },
    ]);
    const m2: MacroDef = createCustomMacro('Quick 2x4 Swap', '4-3-3_2.mc4d', [
      { grip: g2[0], dir: 1, sliceMask: 1 },
      { grip: g2[2], dir: 1, sliceMask: 0 }, // normalized to 1
    ]);

    await saveCustomMacros([m1, m2]);
    const loaded = await loadCustomMacros();
    expect(loaded).toHaveLength(2);
    expect(loaded[0]).toEqual(m1);
    expect(loaded[1]).toEqual(m2);
    expect(loaded[1].moves[1].sliceMask).toBe(1);

    // Deleting one macro and saving preserves the remaining macro
    await saveCustomMacros(loaded.filter((m) => m.id !== m1.id));
    const afterDelete = await loadCustomMacros();
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0].id).toBe(m2.id);
  });

  it('simplifies cancelling adjacent moves before saving', () => {
    const def = loadLocalPuzzleDef('4-3-3_3.mc4d');
    const g = def.getTwistableGrips();
    const raw = [
      { grip: g[0], dir: 1, sliceMask: 1 },
      { grip: g[1], dir: 1, sliceMask: 1 },
      { grip: g[1], dir: -1, sliceMask: 1 },
      { grip: g[2], dir: -1, sliceMask: 2 },
    ];
    expect(simplifyMoveSequence(def, raw)).toEqual([
      { grip: g[0], dir: 1, sliceMask: 1 },
      { grip: g[2], dir: -1, sliceMask: 2 },
    ]);
  });
});

describe('Setup Helper (S · A · S⁻¹) state transitions', () => {
  beforeEach(() => {
    useAppStore.setState({
      mode: 'free',
      activeDrawer: 'none',
      macroDrawerOpen: false,
      setupPhase: 'idle',
      setupMoves: [],
      macroRecording: false,
      macroRecordedMoves: [],
      coachOpen: false,
      coachHint: null,
    });
  });

  it('transitions cleanly through idle -> recording -> applying -> cancelled', () => {
    const def = loadLocalPuzzleDef('4-3-3_3.mc4d');
    const g = def.getTwistableGrips();

    let st = setupHelperStart();
    expect(st).toEqual({ phase: 'recording', moves: [] });

    // Locking empty setup stays in recording
    expect(setupHelperLock(st).phase).toBe('recording');

    st = setupHelperAppendMove(st, { grip: g[0], dir: 1, sliceMask: 0 });
    st = setupHelperAppendMove(st, { grip: g[1], dir: -1, sliceMask: 2 });
    expect(st.moves).toEqual([
      { grip: g[0], dir: 1, sliceMask: 1 },
      { grip: g[1], dir: -1, sliceMask: 2 },
    ]);

    // Undo pops the last recorded move
    st = setupHelperPopMove(st);
    expect(st.moves).toEqual([{ grip: g[0], dir: 1, sliceMask: 1 }]);

    // Record another move, then lock S -> enter applying A
    st = setupHelperAppendMove(st, { grip: g[2], dir: 1, sliceMask: 1 });
    st = setupHelperLock(st);
    expect(st.phase).toBe('applying');
    expect(st.moves).toHaveLength(2);

    // Moves made during applying phase do NOT mutate recorded S moves
    st = setupHelperAppendMove(st, { grip: g[3], dir: 1, sliceMask: 1 });
    expect(st.moves).toHaveLength(2);

    // Cancel returns to idle with empty moves
    st = setupHelperCancel();
    expect(st).toEqual({ phase: 'idle', moves: [] });
  });

  it('restores exact pre-setup state when applying invertTwistMoves(S)', () => {
    const def = loadLocalPuzzleDef('4-3-3_3.mc4d');
    const state = new PuzzleState(def);
    const g = def.getTwistableGrips();
    const initial = Array.from(state.stickers);

    let st = setupHelperStart();
    const setupSeq = [
      { grip: g[0], dir: 1, sliceMask: 1 },
      { grip: g[1], dir: -1, sliceMask: 2 },
      { grip: g[2], dir: 1, sliceMask: 1 },
    ];
    for (const m of setupSeq) {
      expect(state.move(m.grip, m.dir, m.sliceMask)).toBe(true);
      st = setupHelperAppendMove(st, m);
    }
    expect(state.isSolved()).toBe(false);

    st = setupHelperLock(st);
    expect(st.phase).toBe('applying');

    const inv = invertTwistMoves(st.moves);
    for (const m of inv) {
      expect(state.move(m.grip, m.dir, m.sliceMask)).toBe(true);
    }

    expect(Array.from(state.stickers)).toEqual(initial);
    expect(state.isSolved()).toBe(true);
  });

  it('enforces mutual exclusion between setup recording, macro recording, and drawers in the store', () => {
    const store = useAppStore.getState();

    // Start macro recording -> setup recording cancels it
    store.startMacroRecording();
    expect(useAppStore.getState().macroRecording).toBe(true);

    store.startSetupRecording();
    expect(useAppStore.getState().setupPhase).toBe('recording');
    expect(useAppStore.getState().macroRecording).toBe(false);

    // Starting macro recording cancels setup recording
    store.startMacroRecording();
    expect(useAppStore.getState().macroRecording).toBe(true);
    expect(useAppStore.getState().setupPhase).toBe('idle');

    // Macro drawer and Settings drawer are mutually exclusive
    store.setMacroDrawerOpen(true);
    expect(useAppStore.getState().macroDrawerOpen).toBe(true);
    expect(useAppStore.getState().activeDrawer).toBe('macros');

    store.openSettings();
    expect(useAppStore.getState().macroDrawerOpen).toBe(false);
    expect(useAppStore.getState().activeDrawer).toBe('settings');

    store.setMacroDrawerOpen(true);
    expect(useAppStore.getState().macroDrawerOpen).toBe(true);
    expect(useAppStore.getState().activeDrawer).toBe('macros');

    store.closeDrawer();
    expect(useAppStore.getState().macroDrawerOpen).toBe(false);
    expect(useAppStore.getState().activeDrawer).toBe('none');
  });
});
