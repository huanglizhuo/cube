/**
 * Zustand store bridging CubeScene + CubeController + IndexedDB persistence + React UI.
 */
import { create } from 'zustand';
import {
  computeCoachHint,
  computeProgressBreakdown,
  createCustomMacro,
  decodeShareHash,
  findPiecesByColors,
  getAvailableColorCounts,
  getMacroAnchorGrip,
  invertTwistMoves,
  loadMc4d,
  PuzzleDef,
  PuzzleState,
  simplifyMoveSequence,
  type Checkpoint,
  type CoachHint,
  type CubieInfo,
  type MacroDef,
  type Move,
  type ProgressBreakdown,
  type ScrambleLevel,
  type SerializedPuzzleState,
} from '../engine';
import {
  applyMoves,
  computeFormulaDiff,
  FORMULAS,
  getFormulaById,
  invertMoves,
  type FormulaCategory,
  type FormulaDiffResult,
} from '../tutorial/formulas';
import { CURRICULUM_MODULES, getLessonById } from '../tutorial/curriculum';
import { DRILLS, getDrillById } from '../tutorial/drills';
import {
  createDrillInstance,
  createEmptyStepContext,
  evaluateStepGoal,
} from '../tutorial/runner';
import type { DrillInstance, StepEvalContext } from '../tutorial/schema';
import i18n, { resolveInitialLanguage, type AppLanguage } from '../i18n';
import {
  FLAG_HIGHLIGHT,
  resolveFaceColors,
  rgbToHexString,
  type AnimSpeed,
  type CellScreenState,
  type CubeScene,
  type PaletteMode,
  type ThemeMode,
  type TouchSelectionTarget,
} from '../renderer';
import {
  beaconSyncCloudSave,
  CloudSaveApiError,
  createCloudSave,
  fetchCloudSave,
  getCloudCredential,
  parseCloudSaveLocation,
  saveCloudCredential,
  updateCloudSave,
  type CloudSavePayload,
} from '../storage/cloudSave';
import {
  createDebouncedSaver,
  DEFAULT_PREFERENCES,
  loadAllBestRecords,
  loadAllPuzzleRecords,
  loadCustomMacros,
  loadPreferences,
  loadPuzzleRecord,
  saveBestRecord,
  saveCustomMacros,
  savePreferences,
  savePuzzleRecord,
  type PuzzleBestRecord,
  type SavedPuzzleRecord,
  type ScrambleMode,
  type UserPreferences,
} from '../storage/db';
import {
  buildPuzzleCatalog,
  type PuzzleCatalogEntry,
  type PuzzleIndexEntry,
} from '../data/puzzleCatalog';

export type AppMode = 'free' | 'learn' | 'formulas';
export type DrawerType = 'none' | 'settings' | 'learn' | 'formulas' | 'macros';
export type SetupPhase = 'idle' | 'recording' | 'applying';
export type ReplaySource = 'share' | 'log' | 'solve';
export type ReplaySpeed = 0.5 | 1 | 2;

export interface SetupHelperState {
  phase: SetupPhase;
  moves: Move[];
}

export function normalizeMove(move: Move): Move {
  return {
    grip: move.grip,
    dir: move.dir,
    sliceMask: move.sliceMask === 0 ? 1 : move.sliceMask,
  };
}

export function setupHelperStart(): SetupHelperState {
  return { phase: 'recording', moves: [] };
}

export function setupHelperAppendMove(cur: SetupHelperState, move: Move): SetupHelperState {
  if (cur.phase !== 'recording') return cur;
  return { phase: 'recording', moves: [...cur.moves, normalizeMove(move)] };
}

export function setupHelperPopMove(cur: SetupHelperState): SetupHelperState {
  if (cur.phase !== 'recording' || cur.moves.length === 0) return cur;
  return { phase: 'recording', moves: cur.moves.slice(0, -1) };
}

export function setupHelperLock(cur: SetupHelperState): SetupHelperState {
  if (cur.phase !== 'recording' || cur.moves.length === 0) return cur;
  return { phase: 'applying', moves: cur.moves };
}

export function setupHelperCancel(): SetupHelperState {
  return { phase: 'idle', moves: [] };
}

export interface UndoToastState {
  id: number;
  messageKey: string;
  messageParams?: Record<string, string | number>;
  canUndo: boolean;
  expiresAt: number;
  snapshot?: {
    serialized: SerializedPuzzleState;
    scrambleMode: ScrambleMode;
    elapsedMs: number;
    hasActiveFullScramble: boolean;
    timerRunning: boolean;
  };
}

export interface PointerTooltipState {
  x: number;
  y: number;
  messageKey: string;
  id: number;
}

export interface ResultSummary {
  puzzleFile: string;
  elapsedMs: number;
  moves: number;
  isNewBestTime: boolean;
  isNewBestMoves: boolean;
  bestTimeMs: number;
  bestMoves: number;
}

export const IDLE_PAUSE_MS = 2 * 60 * 1000;
export const UNDO_TOAST_DURATION_MS = 6000;
export const POINTER_TOOLTIP_DURATION_MS = 2000;
export const DRAWER_OFFSET_PX = 380;
export const LEARN_DRAWER_OFFSET_PX = 400;
export const FORMULA_DRAWER_OFFSET_PX = 416;

interface FreePlayBackup {
  puzzleFile: string;
  def: PuzzleDef;
  state: PuzzleState;
  scrambleMode: ScrambleMode;
  elapsedMs: number;
  hasActiveFullScramble: boolean;
  timerRunning: boolean;
  timerPausedReason: 'none' | 'hidden' | 'idle';
  activeSliceMask: number;
  filterColorCounts: number[];
  filterUnsolvedOnly: boolean;
  finderOpen: boolean;
  finderColors: number[];
  finderExact: boolean;
}

// Non-reactive singleton references (never stored in React render loops).
let activeScene: CubeScene | null = null;
let activeDef: PuzzleDef | null = null;
let activeState: PuzzleState | null = null;
let sandboxDef: PuzzleDef | null = null;
let sandboxState: PuzzleState | null = null;
let learnDef: PuzzleDef | null = null;
let learnState: PuzzleState | null = null;
let replayDef: PuzzleDef | null = null;
let replayState: PuzzleState | null = null;
let freePlayBackup: FreePlayBackup | null = null;
let preFollowAlongSliceMask = 1;
const defCache = new Map<string, PuzzleDef>();
let formulaPlayTimerId: ReturnType<typeof setTimeout> | null = null;
let learnDemoTimerId: ReturnType<typeof setTimeout> | null = null;
let lastActivityTime = Date.now();
let timerIntervalId: ReturnType<typeof setInterval> | null = null;
let toastTimerId: ReturnType<typeof setTimeout> | null = null;
let tooltipTimerId: ReturnType<typeof setTimeout> | null = null;
let lastTickMs = 0;
let seqCounter = 1;

const puzzleSaver = createDebouncedSaver(220);
const prefsSaver = createDebouncedSaver(150);
const CLOUD_AUTOSYNC_DELAY_MS = 10_000;
let cloudAutoSyncTimerId: ReturnType<typeof setTimeout> | null = null;
let cloudDirty = false;

function cancelCloudAutoSync(): void {
  if (cloudAutoSyncTimerId !== null) {
    clearTimeout(cloudAutoSyncTimerId);
    cloudAutoSyncTimerId = null;
  }
}

function buildCloudPayload(state: AppStoreState): CloudSavePayload | null {
  if (!activeState) return null;
  return {
    version: 1,
    puzzleFile: state.activePuzzleFile,
    state: activeState.serialize(),
    scrambleMode: state.scrambleMode,
    elapsedMs: state.elapsedMs,
    hasActiveFullScramble: state.hasActiveFullScramble,
  };
}

function scheduleCloudAutoSync(state: AppStoreState): void {
  if (
    !state.cloudSaveId ||
    !state.cloudCanEdit ||
    !state.cloudEditToken ||
    state.mode !== 'free' ||
    state.replayActive ||
    !activeState
  ) {
    return;
  }
  cloudDirty = true;
  if (!state.cloudAutoSync) return;
  cancelCloudAutoSync();
  cloudAutoSyncTimerId = setTimeout(() => {
    cloudAutoSyncTimerId = null;
    void useAppStore.getState().syncCloudNow();
  }, CLOUD_AUTOSYNC_DELAY_MS);
}

/** Registers a pre-loaded PuzzleDef in cache (useful for offline unit tests). */
export function registerPuzzleDef(file: string, def: PuzzleDef): void {
  defCache.set(file, def);
}

function clearShareHashFromUrl(): void {
  if (typeof window === 'undefined') return;
  if (window.location.hash.includes('share=')) {
    const cleanUrl = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, '', cleanUrl);
  }
}

function getCurrentDefAndState(): { def: PuzzleDef | null; state: PuzzleState | null } {
  const s = useAppStore.getState();
  if (s.replayActive) return { def: replayDef, state: replayState };
  if (s.mode === 'formulas') return { def: sandboxDef, state: sandboxState };
  if (s.mode === 'learn') return { def: learnDef, state: learnState };
  return { def: activeDef, state: activeState };
}

export function getActivePuzzleDef(): PuzzleDef | null {
  return getCurrentDefAndState().def;
}

export function getFormulaGripFace(formulaId: string, move: Move): number {
  const f = getFormulaById(formulaId);
  if (!f) return 0;
  const def = defCache.get(f.targetPuzzle);
  if (!def || move.grip < 0 || move.grip >= def.nGrips) return 0;
  return def.grip2face[move.grip];
}

export function getFormulaSliceIndex(move: Move): number {
  if (move.sliceMask <= 1) return 1;
  return Math.floor(Math.log2(move.sliceMask)) + 1;
}

// ---- Pure helpers (exported for unit tests) ----

export function computeMaxSlices(def: PuzzleDef): number {
  let max = 1;
  for (let f = 0; f < def.nFaces; f++) {
    const n = def.getNumSlicesForFace(f);
    if (n > max) max = n;
  }
  return max;
}

/**
 * Computes a per-sticker visibility mask (`1` = visible, `0` = ghosted & ignore picking).
 * Returns `null` when no filter is active.
 */
export function buildFilterMask(
  def: PuzzleDef,
  state: ArrayLike<number>,
  filterColorCounts: readonly number[],
  filterUnsolvedOnly: boolean,
): Uint8Array | null {
  if (filterColorCounts.length === 0 && !filterUnsolvedOnly) {
    return null;
  }
  const colorCountSet = filterColorCounts.length > 0 ? new Set(filterColorCounts) : null;
  const mask = new Uint8Array(def.nStickers);
  const s2f = def.sticker2face;

  for (let c = 0; c < def.nCubies; c++) {
    const stickers = def.cubieToStickers[c];
    const countOk = colorCountSet === null || colorCountSet.has(stickers.length);
    if (!countOk) continue;

    let solvedOk = true;
    if (filterUnsolvedOnly) {
      let isSolved = true;
      for (let i = 0; i < stickers.length; i++) {
        const s = stickers[i];
        if (state[s] !== s2f[s]) {
          isSolved = false;
          break;
        }
      }
      solvedOk = !isSolved;
    }

    if (solvedOk) {
      for (let i = 0; i < stickers.length; i++) {
        mask[stickers[i]] = 1;
      }
    }
  }
  return mask;
}

export function formatTimeMs(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const totalSeconds = Math.floor(safe / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function isPuzzleRecordInProgress(rec?: SavedPuzzleRecord | null): boolean {
  if (!rec) return false;
  if (rec.scrambleMode !== 'none') return true;
  if (rec.state.historyIndex > 0) return true;
  return false;
}

// ---- Store interface ----

export interface AppStoreState {
  // Initialization & catalog
  initialized: boolean;
  catalog: PuzzleCatalogEntry[];
  puzzleIndex: number;
  activePuzzleFile: string;
  loading: boolean;
  error: string | null;

  // Preferences
  theme: ThemeMode;
  language: AppLanguage;
  paletteMode: PaletteMode;
  showSymbols: boolean;
  animSpeed: AnimSpeed;
  faceShrink: number;
  stickerShrink: number;
  eyeW: number;
  onboardingCompleted: boolean;
  completedLessonIds: string[];
  completedDrillIds: string[];

  // Learn Mode (5-Module Curriculum & Micro-Drills)
  learnTab: 'courses' | 'drills';
  activeLessonId: string | null;
  activeStepIndex: number;
  learnStepGoalMet: boolean;
  learnStepCtx: StepEvalContext;
  learnDemoPlaying: boolean;
  learnLoading: boolean;
  activeDrillId: string | null;
  activeDrillInstance: DrillInstance | null;
  drillMovesUsed: number;
  drillSolved: boolean;
  drillDemoPlaying: boolean;
  drillVariantSeq: number;
  drillShowHint: boolean;

  // Onboarding Tour
  tourOpen: boolean;
  tourStep: number;
  tourDidRotateCenter: boolean;
  tourDidTwist: boolean;
  tourDidUndo: boolean;

  // Formula Sandbox
  formulaCategory: FormulaCategory | 'all';
  activeFormulaId: string;
  formulaMoves: Move[];
  formulaDiff: FormulaDiffResult | null;
  formulaStep: number;
  formulaDiffFocus: boolean;
  formulaShowArrows: boolean;
  formulaInverse: boolean;
  formulaSlowMo: boolean;
  formulaPlaying: boolean;
  formulaFollowAlong: boolean;
  formulaFollowDone: boolean;
  formulaFaceColors: string[];
  formulaLoading: boolean;

  // Mode & UI panels
  mode: AppMode;
  activeDrawer: DrawerType;
  mobileSheetExpanded: boolean;
  cellNavCollapsed: boolean;
  pickerOpen: boolean;
  bookmarksOpen: boolean;
  narrowScreen: boolean;
  selectedTouchTarget: TouchSelectionTarget | null;

  // Live puzzle state
  moveCount: number;
  canUndo: boolean;
  canRedo: boolean;
  isSolved: boolean;
  scrambleMode: ScrambleMode;
  fullScrambleCount: number;
  checkpoints: readonly Checkpoint[];
  progressBreakdown: ProgressBreakdown | null;
  availableColorCounts: number[];
  maxSlices: number;
  activeSliceMask: number;
  cellStates: CellScreenState[];
  faceColorHexes: string[];
  nFaces: number;
  fps: number;

  // Filter & Finder
  filterColorCounts: number[];
  filterUnsolvedOnly: boolean;
  finderOpen: boolean;
  finderColors: number[];
  finderExact: boolean;
  matchedCubies: CubieInfo[];

  // Conjugate Setup Helper (S · A · S⁻¹)
  setupPhase: SetupPhase;
  setupMoves: Move[];

  // Visual Macros
  macroDrawerOpen: boolean;
  customMacros: MacroDef[];
  macroRecording: boolean;
  macroRecordedMoves: Move[];

  // Heuristic Coach
  coachOpen: boolean;
  coachHint: CoachHint | null;

  // Share Modal & Replay Mode
  shareModalOpen: boolean;
  replayActive: boolean;
  replayPuzzleFile: string;
  replayMoves: Move[];
  replayStep: number;
  replayPlaying: boolean;
  replaySpeed: ReplaySpeed;
  replaySource: ReplaySource;
  replayScrambleCount?: number;

  // Cloud Saves (Cloudflare D1)
  cloudSaveId: string | null;
  cloudCanEdit: boolean;
  cloudEditToken: string | null;
  cloudAutoSync: boolean;
  cloudSyncStatus: 'idle' | 'saving' | 'saved' | 'error';
  cloudLastSyncedAt: number | null;
  cloudError: string | null;

  // Timer & Solve result
  elapsedMs: number;
  hasActiveFullScramble: boolean;
  timerRunning: boolean;
  timerPausedReason: 'none' | 'hidden' | 'idle';
  resultSummary: ResultSummary | null;

  // Persistence caches
  savedRecords: Record<string, SavedPuzzleRecord>;
  bestRecords: Record<string, PuzzleBestRecord>;

  // Transient feedback
  undoToast: UndoToastState | null;
  pointerTooltip: PointerTooltipState | null;

  // Actions
  attachScene: (scene: CubeScene | null) => void;
  bootstrap: () => Promise<void>;
  loadPuzzle: (file: string) => Promise<void>;
  setNarrowScreen: (narrow: boolean) => void;
  syncViewportOffsets: () => void;
  setMobileSheetExpanded: (expanded: boolean) => void;
  setCellNavCollapsed: (collapsed: boolean) => void;
  setSelectedTouchTarget: (target: TouchSelectionTarget | null) => void;
  clearTouchSelection: () => void;
  commitTouchTwist: (dir: 1 | -1) => void;
  setFps: (fps: number) => void;

  // Navigation & mode
  setMode: (mode: AppMode) => void;
  openSettings: () => void;
  closeDrawer: () => void;
  setPickerOpen: (open: boolean) => void;
  setBookmarksOpen: (open: boolean) => void;

  // Preferences actions
  setTheme: (theme: ThemeMode) => void;
  setLanguage: (lang: AppLanguage) => void;
  setPaletteMode: (mode: PaletteMode) => void;
  setShowSymbols: (show: boolean) => void;
  setAnimSpeed: (speed: AnimSpeed) => void;
  setFaceShrink: (val: number) => void;
  setStickerShrink: (val: number) => void;
  setEyeW: (val: number) => void;
  resetVisualDefaults: () => void;

  // Puzzle actions
  syncDerivedState: () => void;
  onTwistCommitted: (move?: Move) => void;
  scramble: (level: ScrambleLevel) => void;
  resetPuzzle: () => void;
  undo: () => void;
  redo: () => void;
  saveCheckpoint: (label?: string) => void;
  restoreCheckpoint: (id: string) => void;
  deleteCheckpoint: (id: string) => void;
  setActiveSliceIndex: (sliceIndex: number) => void;
  setActiveSliceMask: (mask: number) => void;

  // View & Cell Navigator
  refreshCellStates: () => void;
  rotateFaceToCenter: (faceIndex: number) => void;
  bringOuterCellToCenter: () => void;
  resetView: () => void;

  // Filter & Finder
  toggleFilterColorCount: (count: number) => void;
  clearFilterColorCounts: () => void;
  toggleFilterUnsolvedOnly: () => void;
  resetFilters: () => void;
  setFinderOpen: (open: boolean) => void;
  toggleFinderColor: (colorIdx: number) => void;
  clearFinderColors: () => void;
  setFinderExact: (exact: boolean) => void;
  focusOnPiece: (cubieIdx: number) => void;

  // Feedback & Result
  showUndoToast: (opts: Omit<UndoToastState, 'id' | 'expiresAt'>) => void;
  triggerToastUndo: () => void;
  dismissUndoToast: () => void;
  showPointerTooltip: (x: number, y: number, messageKey: string) => void;
  dismissPointerTooltip: () => void;
  dismissResultModal: () => void;

  // Timer lifecycle
  recordUserActivity: () => void;
  handleVisibilityChange: (hidden: boolean) => void;

  // Onboarding Tour actions
  startTour: () => void;
  setTourStep: (step: number) => void;
  notifyTourCellClicked: () => void;
  completeTour: () => void;
  skipTour: () => void;

  // Formula Sandbox actions
  setFormulaCategory: (category: FormulaCategory | 'all') => void;
  selectFormula: (id: string) => Promise<void>;
  setFormulaDiffFocus: (on: boolean) => void;
  setFormulaShowArrows: (on: boolean) => void;
  setFormulaInverse: (inv: boolean) => void;
  setFormulaSlowMo: (on: boolean) => void;
  setFormulaStep: (step: number, options?: { animate?: boolean }) => void;
  formulaStepForward: () => void;
  formulaStepBack: () => void;
  formulaReset: () => void;
  setFormulaPlaying: (playing: boolean) => void;
  setFormulaFollowAlong: (on: boolean) => void;
  checkFollowAlongTwist: (grip: number, dir: number, sliceMask: number) => boolean;

  // Learn Mode & Micro-Drills actions
  setLearnTab: (tab: 'courses' | 'drills') => void;
  openLesson: (lessonId: string, stepIndex?: number) => Promise<void>;
  closeActiveLesson: () => void;
  setLessonStep: (stepIndex: number) => Promise<void>;
  resetLessonStep: () => void;
  watchLessonDemo: () => void;
  stopLearnDemo: () => void;
  completeActiveLesson: () => void;
  openFormulaFromLearn: (formulaId: string) => void;
  openDrill: (drillId: string, seed?: number) => Promise<void>;
  closeActiveDrill: () => void;
  newDrillVariant: () => void;
  resetActiveDrill: () => void;
  watchDrillSolution: () => void;
  setDrillShowHint: (show: boolean) => void;

  // Conjugate Setup Helper actions (S · A · S⁻¹)
  startSetupRecording: () => void;
  lockSetupAndApply: () => void;
  undoSetupInverse: () => void;
  cancelSetup: () => void;

  // Visual Macros actions
  setMacroDrawerOpen: (open: boolean) => void;
  startMacroRecording: () => void;
  stopAndSaveMacro: (name: string, simplify?: boolean) => MacroDef | null;
  cancelMacroRecording: () => void;
  deleteCustomMacro: (id: string) => void;
  applyMacro: (moves: readonly Move[], inverse?: boolean) => void;
  previewMacroAnchor: (moves: readonly Move[] | null) => void;

  // Heuristic Coach actions
  setCoachOpen: (open: boolean) => void;
  focusCoachTarget: () => void;
  previewCoachSuggestedMove: (show: boolean) => void;
  applyCoachSuggestedMove: () => void;
  openCoachRecommendedFormula: () => void;

  // Share Modal & Replay Mode actions
  setShareModalOpen: (open: boolean) => void;
  getCurrentHistoryMoves: () => Move[];
  enterReplay: (
    puzzleFile: string,
    moves: Move[],
    source: ReplaySource,
    scrambleCount?: number,
    initialStep?: number,
  ) => Promise<void>;
  setReplayStep: (step: number) => void;
  stepReplay: (delta: 1 | -1) => void;
  toggleReplayPlaying: () => void;
  setReplayPlaying: (playing: boolean) => void;
  setReplaySpeed: (speed: ReplaySpeed) => void;
  takeOverFromReplay: () => Promise<void>;
  exitReplay: () => Promise<void>;
  importMovesAndPlay: (puzzleFile: string, moves: Move[]) => Promise<void>;
  handleHashChange: () => Promise<void>;

  // Cloud Saves actions
  saveToCloud: (forceFork?: boolean) => Promise<void>;
  loadFromCloud: (id: string, editTokenFromUrl?: string) => Promise<boolean>;
  setCloudAutoSync: (enabled: boolean) => void;
  syncCloudNow: () => Promise<void>;
  flushCloudBeacon: () => boolean;
}

function getPrefsFromState(s: AppStoreState): UserPreferences {
  return {
    theme: s.theme,
    language: s.language,
    paletteMode: s.paletteMode,
    showSymbols: s.showSymbols,
    animSpeed: s.animSpeed,
    faceShrink: s.faceShrink,
    stickerShrink: s.stickerShrink,
    eyeW: s.eyeW,
    lastPuzzleFile: s.activePuzzleFile,
    onboardingCompleted: s.onboardingCompleted,
    completedLessonIds: s.completedLessonIds,
    completedDrillIds: s.completedDrillIds,
  };
}

function scheduleSavePrefs(state: AppStoreState): void {
  const prefs = getPrefsFromState(state);
  prefsSaver.schedule(() => savePreferences(prefs));
}

function scheduleSaveCurrentPuzzle(state: AppStoreState): void {
  // Never overwrite Free-play IndexedDB while inside Formula Sandbox, Learn mode, or Replay mode.
  if (state.mode !== 'free' || state.replayActive || !activeState) return;
  const record: SavedPuzzleRecord = {
    puzzleFile: state.activePuzzleFile,
    state: activeState.serialize(),
    scrambleMode: state.scrambleMode,
    elapsedMs: state.elapsedMs,
    hasActiveFullScramble: state.hasActiveFullScramble,
    updatedAt: Date.now(),
  };
  useAppStore.setState((prev) => ({
    savedRecords: {
      ...prev.savedRecords,
      [record.puzzleFile]: record,
    },
  }));
  puzzleSaver.schedule(() => savePuzzleRecord(record));
  scheduleCloudAutoSync(useAppStore.getState());
}

function syncSceneSidebarOffset(drawer: DrawerType, narrow: boolean): void {
  if (!activeScene) return;
  if (drawer === 'none') {
    activeScene.setSidebarOffset(0);
    activeScene.setBottomSheetOffset(0);
    return;
  }
  if (narrow) {
    activeScene.setSidebarOffset(0);
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    activeScene.setBottomSheetOffset(vh * 0.46);
    return;
  }
  const px =
    drawer === 'formulas'
      ? FORMULA_DRAWER_OFFSET_PX
      : drawer === 'learn'
        ? LEARN_DRAWER_OFFSET_PX
        : DRAWER_OFFSET_PX;
  activeScene.setSidebarOffset(px);
  activeScene.setBottomSheetOffset(0);
}

function recomputeAndSyncCoach(forcePulse = false): CoachHint | null {
  const s = useAppStore.getState();
  if (!s.coachOpen || s.mode !== 'free' || !activeDef || !activeState) {
    if (forcePulse && s.mode === 'free') {
      applySceneFilterAndFinder(
        s.filterColorCounts,
        s.filterUnsolvedOnly,
        s.finderOpen,
        s.finderColors,
        s.finderExact,
      );
    }
    return null;
  }
  const hint = computeCoachHint(activeDef, activeState);
  if (hint.targetCubieIdx !== null) {
    activeScene?.setPulsingCubies([hint.targetCubieIdx]);
  } else {
    activeScene?.setPulsingCubies([]);
  }
  return hint;
}

function finalizeFreeModeStateAfterMove(prev: AppStoreState): Partial<AppStoreState> {
  if (!activeDef || !activeState) return {};
  const isSolved = activeState.isSolved();
  const moves = activeState.getMoveCount();

  const matched = applySceneFilterAndFinder(
    prev.filterColorCounts,
    prev.filterUnsolvedOnly,
    prev.finderOpen,
    prev.finderColors,
    prev.finderExact,
  );

  const nextUpdates: Partial<AppStoreState> = {
    moveCount: moves,
    canUndo: activeState.canUndo(),
    canRedo: activeState.canRedo(),
    isSolved,
    checkpoints: [...activeState.getCheckpoints()],
    progressBreakdown: computeProgressBreakdown(activeDef, activeState.stickers),
    matchedCubies: matched,
  };

  if (prev.coachOpen) {
    const hint = computeCoachHint(activeDef, activeState);
    nextUpdates.coachHint = hint;
    if (hint.targetCubieIdx !== null) {
      activeScene?.setPulsingCubies([hint.targetCubieIdx]);
    } else {
      activeScene?.setPulsingCubies([]);
    }
  }

  if (isSolved && prev.hasActiveFullScramble) {
    const elapsedMs = prev.elapsedMs;
    const existing = prev.bestRecords[prev.activePuzzleFile];
    const isNewBestTime = existing?.bestTimeMs == null || elapsedMs < existing.bestTimeMs;
    const isNewBestMoves = existing?.bestMoves == null || moves < existing.bestMoves;
    const bestTimeMs = isNewBestTime ? elapsedMs : existing!.bestTimeMs!;
    const bestMoves = isNewBestMoves ? moves : existing!.bestMoves!;

    const nextBest: PuzzleBestRecord = {
      puzzleFile: prev.activePuzzleFile,
      bestTimeMs,
      bestMoves,
      solvedCount: (existing?.solvedCount ?? 0) + 1,
      updatedAt: Date.now(),
    };

    void saveBestRecord(nextBest);

    nextUpdates.hasActiveFullScramble = false;
    nextUpdates.timerRunning = false;
    nextUpdates.timerPausedReason = 'none';
    nextUpdates.scrambleMode = 'none';
    nextUpdates.bestRecords = {
      ...prev.bestRecords,
      [nextBest.puzzleFile]: nextBest,
    };
    nextUpdates.resultSummary = {
      puzzleFile: prev.activePuzzleFile,
      elapsedMs,
      moves,
      isNewBestTime,
      isNewBestMoves,
      bestTimeMs,
      bestMoves,
    };
  }

  return nextUpdates;
}

function stopFormulaPlayTimer(): void {
  if (formulaPlayTimerId !== null) {
    clearTimeout(formulaPlayTimerId);
    formulaPlayTimerId = null;
  }
}

function stopLearnDemoTimer(): void {
  if (learnDemoTimerId !== null) {
    clearTimeout(learnDemoTimerId);
    learnDemoTimerId = null;
  }
}

function captureFreePlayBackupIfNeeded(): void {
  if (freePlayBackup) return;
  const s = useAppStore.getState();
  if (s.mode !== 'free' || s.replayActive || !activeDef || !activeState) return;
  void puzzleSaver.flush();
  freePlayBackup = {
    puzzleFile: s.activePuzzleFile,
    def: activeDef,
    state: activeState,
    scrambleMode: s.scrambleMode,
    elapsedMs: s.elapsedMs,
    hasActiveFullScramble: s.hasActiveFullScramble,
    timerRunning: s.timerRunning,
    timerPausedReason: s.timerPausedReason,
    activeSliceMask: s.activeSliceMask,
    filterColorCounts: [...s.filterColorCounts],
    filterUnsolvedOnly: s.filterUnsolvedOnly,
    finderOpen: s.finderOpen,
    finderColors: [...s.finderColors],
    finderExact: s.finderExact,
  };
}

function evaluateCurrentLearnGoal(): void {
  const s = useAppStore.getState();
  if (s.mode !== 'learn' || !learnDef || !learnState) return;
  if (s.learnTab === 'courses' && s.activeLessonId) {
    const lesson = getLessonById(s.activeLessonId);
    const step = lesson?.steps[s.activeStepIndex];
    if (!step) return;
    const met = evaluateStepGoal(step.goal, learnDef, learnState, s.learnStepCtx);
    if (met !== s.learnStepGoalMet) {
      useAppStore.setState({ learnStepGoalMet: met });
    }
  }
}

function scheduleLearnMoveQueue(
  moves: readonly Move[],
  idx: number,
  onTickDone: () => void,
  onAllDone: () => void,
): void {
  stopLearnDemoTimer();
  if (idx >= moves.length) {
    onAllDone();
    return;
  }
  const m = moves[idx];
  const durationMs = 520;
  const delayMs = 620;
  if (!activeScene || !learnDef || !learnState) {
    onAllDone();
    return;
  }
  activeScene.enqueueTwist(m.grip, m.dir, m.sliceMask, { durationMs });
  const cellStates = activeScene.getCellScreenStates();
  const f = learnDef.grip2face[m.grip];
  if (cellStates[f]?.status === 'culled') {
    activeScene.rotateFaceToCenter(f, 340);
  }
  onTickDone();
  learnDemoTimerId = setTimeout(() => {
    learnDemoTimerId = null;
    if (useAppStore.getState().mode !== 'learn') return;
    scheduleLearnMoveQueue(moves, idx + 1, onTickDone, onAllDone);
  }, delayMs);
}

async function loadCachedPuzzleDef(file: string): Promise<PuzzleDef> {
  const cached = defCache.get(file);
  if (cached) return cached;
  const data = await loadMc4d(`/puzzles/${file}`);
  const def = new PuzzleDef(data);
  defCache.set(file, def);
  return def;
}

function applyTourStepSpotlight(step: number, tourOpen: boolean): void {
  if (!activeScene || !activeDef) return;
  if (!tourOpen || step !== 2) {
    const s = useAppStore.getState();
    if (s.mode !== 'formulas') {
      activeScene.setHighlightedStickers([]);
      applySceneFilterAndFinder(
        s.filterColorCounts,
        s.filterUnsolvedOnly,
        s.finderOpen,
        s.finderColors,
        s.finderExact,
      );
    }
    return;
  }

  // Step 2: Spotlight the center cell distinctly against the 6 visible outer cells.
  const centerFace = activeScene.getCenterFaceIndex();
  const centerStickers: number[] = [];
  const mask = new Uint8Array(activeDef.nStickers);
  for (let s = 0; s < activeDef.nStickers; s++) {
    mask[s] = 1;
    if (activeDef.sticker2face[s] === centerFace) {
      centerStickers.push(s);
    }
  }
  activeScene.setFilterMask(mask);
  activeScene.setHighlightedStickers(centerStickers, FLAG_HIGHLIGHT.pulse);
}

function buildGripHighlightStickers(def: PuzzleDef, grip: number, sliceMask: number): number[] {
  const slice = def.getGripSliceMask(grip, sliceMask);
  const out: number[] = [];
  for (let s = 0; s < def.nStickers; s++) {
    if (slice[s] === 1) out.push(s);
  }
  return out;
}

function syncSandboxSceneOverlays(): void {
  if (!activeScene || !sandboxDef || !sandboxState) return;
  const s = useAppStore.getState();
  if (s.mode !== 'formulas') return;

  if (s.formulaFollowAlong && !s.formulaFollowDone && s.formulaStep < s.formulaMoves.length) {
    const expected = s.formulaMoves[s.formulaStep];
    const dirSign: 1 | -1 = expected.dir >= 0 ? 1 : -1;
    const gripStickers = buildGripHighlightStickers(sandboxDef, expected.grip, expected.sliceMask);
    activeScene.setFilterMask(null);
    activeScene.setPulsingCubies([]);
    activeScene.setHighlightedStickers(gripStickers, FLAG_HIGHLIGHT.active);
    activeScene.setForcedTwistTarget({
      grip: expected.grip,
      dir: dirSign,
      sliceMask: expected.sliceMask,
    });
    activeScene.setDiffOverlay(s.formulaShowArrows && s.formulaDiff ? s.formulaDiff.diff : null);
    return;
  }

  activeScene.setForcedTwistTarget(null);
  activeScene.setHighlightedStickers([]);
  activeScene.setPulsingCubies([]);
  activeScene.setFilterMask(s.formulaDiffFocus && s.formulaDiff ? s.formulaDiff.diffMask : null);
  activeScene.setDiffOverlay(s.formulaShowArrows && s.formulaDiff ? s.formulaDiff.diff : null);
}

function restoreFreePlayFromBackup(): void {
  stopFormulaPlayTimer();
  stopLearnDemoTimer();
  if (!freePlayBackup) return;
  const backup = freePlayBackup;
  freePlayBackup = null;
  sandboxDef = null;
  sandboxState = null;
  learnDef = null;
  learnState = null;
  replayDef = null;
  replayState = null;

  activeDef = backup.def;
  activeState = backup.state;

  const s = useAppStore.getState();
  if (activeScene) {
    activeScene.setForcedTwistTarget(null);
    activeScene.setDiffOverlay(null);
    activeScene.setHighlightedStickers([]);
    activeScene.loadPuzzle(backup.def, backup.state, false);
    applySceneFilterAndFinder(
      backup.filterColorCounts,
      backup.filterUnsolvedOnly,
      backup.finderOpen,
      backup.finderColors,
      backup.finderExact,
    );
  }

  lastActivityTime = Date.now();
  lastTickMs = Date.now();

  useAppStore.setState({
    activePuzzleFile: backup.puzzleFile,
    puzzleIndex: Math.max(0, s.catalog.findIndex((c) => c.file === backup.puzzleFile)),
    scrambleMode: backup.scrambleMode,
    fullScrambleCount: backup.def.fullScramble,
    elapsedMs: backup.elapsedMs,
    hasActiveFullScramble: backup.hasActiveFullScramble,
    timerRunning: backup.timerRunning && !backup.state.isSolved() && !(typeof document !== 'undefined' && document.hidden),
    timerPausedReason: backup.timerPausedReason,
    activeSliceMask: backup.activeSliceMask,
    maxSlices: computeMaxSlices(backup.def),
    availableColorCounts: getAvailableColorCounts(backup.def),
    nFaces: backup.def.nFaces,
    faceColorHexes: computeFaceColorHexes(backup.def, s.paletteMode),
    filterColorCounts: backup.filterColorCounts,
    filterUnsolvedOnly: backup.filterUnsolvedOnly,
    finderOpen: backup.finderOpen,
    finderColors: backup.finderColors,
    finderExact: backup.finderExact,
    moveCount: backup.state.getMoveCount(),
    canUndo: backup.state.canUndo(),
    canRedo: backup.state.canRedo(),
    isSolved: backup.state.isSolved(),
    checkpoints: [...backup.state.getCheckpoints()],
    progressBreakdown: computeProgressBreakdown(backup.def, backup.state.stickers),
    cellStates: activeScene ? activeScene.getCellScreenStates() : [],
    formulaPlaying: false,
    formulaFollowAlong: false,
    formulaFollowDone: false,
    learnDemoPlaying: false,
    drillDemoPlaying: false,
    replayActive: false,
    replayPuzzleFile: '',
    replayMoves: [],
    replayStep: 0,
    replayPlaying: false,
    replayScrambleCount: undefined,
  });
}

function scheduleNextFormulaPlayTick(): void {
  stopFormulaPlayTimer();
  const st = useAppStore.getState();
  if (!st.formulaPlaying || st.mode !== 'formulas') return;
  if (st.formulaStep >= st.formulaMoves.length) {
    useAppStore.setState({ formulaPlaying: false });
    return;
  }
  const delayMs = st.formulaSlowMo ? 820 : 420;
  formulaPlayTimerId = setTimeout(() => {
    formulaPlayTimerId = null;
    const cur = useAppStore.getState();
    if (!cur.formulaPlaying || cur.mode !== 'formulas') return;
    if (cur.formulaStep < cur.formulaMoves.length) {
      cur.formulaStepForward();
      if (useAppStore.getState().formulaStep < useAppStore.getState().formulaMoves.length) {
        scheduleNextFormulaPlayTick();
      } else {
        useAppStore.setState({ formulaPlaying: false });
      }
    } else {
      useAppStore.setState({ formulaPlaying: false });
    }
  }, delayMs);
}

function applySceneFilterAndFinder(
  filterColorCounts: readonly number[],
  filterUnsolvedOnly: boolean,
  finderOpen: boolean,
  finderColors: readonly number[],
  finderExact: boolean,
): CubieInfo[] {
  const { def, state } = getCurrentDefAndState();
  if (!def || !state) return [];

  const filterMask = buildFilterMask(
    def,
    state.stickers,
    filterColorCounts,
    filterUnsolvedOnly,
  );
  activeScene?.setFilterMask(filterMask);

  const matched =
    finderOpen && finderColors.length > 0
      ? findPiecesByColors(def, state.stickers, finderColors, { exact: finderExact })
      : [];

  activeScene?.setPulsingCubies(matched.map((c) => c.cubieIndex));
  return matched;
}

function computeFaceColorHexes(def: PuzzleDef | null, paletteMode: PaletteMode): string[] {
  if (!def) return [];
  return resolveFaceColors(def.faceColors, def.nFaces, paletteMode).map(rgbToHexString);
}

function ensureTimerLoop(): void {
  if (timerIntervalId !== null) return;
  lastTickMs = Date.now();
  timerIntervalId = setInterval(() => {
    const now = Date.now();
    const dt = Math.max(0, Math.min(2000, now - lastTickMs));
    lastTickMs = now;

    const st = useAppStore.getState();
    if (st.mode !== 'free' || !st.hasActiveFullScramble || !st.timerRunning || st.isSolved) {
      return;
    }

    if (typeof document !== 'undefined' && document.hidden) {
      useAppStore.setState({ timerRunning: false, timerPausedReason: 'hidden' });
      return;
    }

    if (now - lastActivityTime >= IDLE_PAUSE_MS) {
      useAppStore.setState({ timerRunning: false, timerPausedReason: 'idle' });
      return;
    }

    useAppStore.setState({ elapsedMs: st.elapsedMs + dt });
  }, 100);
}

export const useAppStore = create<AppStoreState>((set, get) => ({
  initialized: false,
  catalog: [],
  puzzleIndex: 1,
  activePuzzleFile: DEFAULT_PREFERENCES.lastPuzzleFile,
  loading: false,
  error: null,

  theme: DEFAULT_PREFERENCES.theme,
  language: resolveInitialLanguage(),
  paletteMode: DEFAULT_PREFERENCES.paletteMode,
  showSymbols: DEFAULT_PREFERENCES.showSymbols,
  animSpeed: DEFAULT_PREFERENCES.animSpeed,
  faceShrink: DEFAULT_PREFERENCES.faceShrink,
  stickerShrink: DEFAULT_PREFERENCES.stickerShrink,
  eyeW: DEFAULT_PREFERENCES.eyeW,
  onboardingCompleted: DEFAULT_PREFERENCES.onboardingCompleted,
  completedLessonIds: [],
  completedDrillIds: [],

  learnTab: 'courses',
  activeLessonId: null,
  activeStepIndex: 0,
  learnStepGoalMet: false,
  learnStepCtx: createEmptyStepContext(),
  learnDemoPlaying: false,
  learnLoading: false,
  activeDrillId: null,
  activeDrillInstance: null,
  drillMovesUsed: 0,
  drillSolved: false,
  drillDemoPlaying: false,
  drillVariantSeq: 1,
  drillShowHint: false,

  tourOpen: false,
  tourStep: 1,
  tourDidRotateCenter: false,
  tourDidTwist: false,
  tourDidUndo: false,

  formulaCategory: 'all',
  activeFormulaId: FORMULAS[0].id,
  formulaMoves: [...FORMULAS[0].moves],
  formulaDiff: null,
  formulaStep: 0,
  formulaDiffFocus: true,
  formulaShowArrows: true,
  formulaInverse: false,
  formulaSlowMo: false,
  formulaPlaying: false,
  formulaFollowAlong: false,
  formulaFollowDone: false,
  formulaFaceColors: [],
  formulaLoading: false,

  mode: 'free',
  activeDrawer: 'none',
  mobileSheetExpanded: false,
  cellNavCollapsed: false,
  pickerOpen: false,
  bookmarksOpen: false,
  narrowScreen: typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  selectedTouchTarget: null,

  moveCount: 0,
  canUndo: false,
  canRedo: false,
  isSolved: true,
  scrambleMode: 'none',
  fullScrambleCount: 30,
  checkpoints: [],
  progressBreakdown: null,
  availableColorCounts: [],
  maxSlices: 3,
  activeSliceMask: 1,
  cellStates: [],
  faceColorHexes: [],
  nFaces: 8,
  fps: 0,

  filterColorCounts: [],
  filterUnsolvedOnly: false,
  finderOpen: false,
  finderColors: [],
  finderExact: false,
  matchedCubies: [],

  setupPhase: 'idle',
  setupMoves: [],

  macroDrawerOpen: false,
  customMacros: [],
  macroRecording: false,
  macroRecordedMoves: [],

  coachOpen: false,
  coachHint: null,

  shareModalOpen: false,
  replayActive: false,
  replayPuzzleFile: '',
  replayMoves: [],
  replayStep: 0,
  replayPlaying: false,
  replaySpeed: 1,
  replaySource: 'share',
  replayScrambleCount: undefined,

  cloudSaveId: null,
  cloudCanEdit: false,
  cloudEditToken: null,
  cloudAutoSync: true,
  cloudSyncStatus: 'idle',
  cloudLastSyncedAt: null,
  cloudError: null,

  elapsedMs: 0,
  hasActiveFullScramble: false,
  timerRunning: false,
  timerPausedReason: 'none',
  resultSummary: null,

  savedRecords: {},
  bestRecords: {},

  undoToast: null,
  pointerTooltip: null,

  attachScene(scene) {
    activeScene = scene;
    if (scene) {
      const s = get();
      scene.setTheme(s.theme);
      scene.setPaletteMode(s.paletteMode);
      scene.setShowSymbols(s.showSymbols);
      scene.setAnimSpeed(s.animSpeed);
      scene.setFaceShrink(s.faceShrink);
      scene.setStickerShrink(s.stickerShrink);
      scene.setEyeW(s.eyeW);
      syncSceneSidebarOffset(s.activeDrawer, s.narrowScreen);
      if (activeDef && activeState) {
        scene.loadPuzzle(activeDef, activeState);
        applySceneFilterAndFinder(
          s.filterColorCounts,
          s.filterUnsolvedOnly,
          s.finderOpen,
          s.finderColors,
          s.finderExact,
        );
        set({ cellStates: scene.getCellScreenStates() });
      }
      ensureTimerLoop();
    } else if (timerIntervalId !== null) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
  },

  async bootstrap() {
    if (get().initialized) return;
    set({ loading: true, error: null });

    try {
      const [prefs, allSaved, allBest, loadedMacros, indexResp] = await Promise.all([
        loadPreferences(),
        loadAllPuzzleRecords(),
        loadAllBestRecords(),
        loadCustomMacros(),
        fetch('/puzzles/index.json'),
      ]);

      if (!indexResp.ok) {
        throw new Error(`Failed to fetch puzzle catalog (HTTP ${indexResp.status})`);
      }

      const indexEntries = (await indexResp.json()) as PuzzleIndexEntry[];
      const catalog = buildPuzzleCatalog(indexEntries);

      const language = resolveInitialLanguage(prefs?.language);
      await i18n.changeLanguage(language);

      const theme: ThemeMode = prefs?.theme ?? DEFAULT_PREFERENCES.theme;
      const paletteMode: PaletteMode = prefs?.paletteMode ?? DEFAULT_PREFERENCES.paletteMode;
      const showSymbols = prefs?.showSymbols ?? DEFAULT_PREFERENCES.showSymbols;
      const animSpeed: AnimSpeed = prefs?.animSpeed ?? DEFAULT_PREFERENCES.animSpeed;
      const faceShrink = prefs?.faceShrink ?? DEFAULT_PREFERENCES.faceShrink;
      const stickerShrink = prefs?.stickerShrink ?? DEFAULT_PREFERENCES.stickerShrink;
      const eyeW = Math.max(1.05, prefs?.eyeW ?? DEFAULT_PREFERENCES.eyeW);
      const onboardingCompleted = prefs?.onboardingCompleted ?? DEFAULT_PREFERENCES.onboardingCompleted;
      const completedLessonIds = Array.isArray(prefs?.completedLessonIds)
        ? prefs.completedLessonIds
        : [];
      const completedDrillIds = Array.isArray(prefs?.completedDrillIds)
        ? prefs.completedDrillIds
        : [];

      const wantedFile = prefs?.lastPuzzleFile ?? DEFAULT_PREFERENCES.lastPuzzleFile;
      const initialFile = catalog.some((c) => c.file === wantedFile)
        ? wantedFile
        : catalog[1]?.file ?? catalog[0]?.file ?? DEFAULT_PREFERENCES.lastPuzzleFile;

      const decodedShare =
        typeof window !== 'undefined' ? decodeShareHash(window.location.hash) : null;
      const validShare =
        decodedShare && catalog.some((c) => c.file === decodedShare.puzzleFile)
          ? decodedShare
          : null;

      const cloudLoc =
        typeof window !== 'undefined'
          ? parseCloudSaveLocation(window.location.pathname, window.location.hash)
          : null;

      // Immediately strip `#edit=<token>` from the address bar so secrets don't linger.
      if (cloudLoc?.editToken && typeof window !== 'undefined') {
        await saveCloudCredential(cloudLoc.id, cloudLoc.editToken, '');
        const cleanUrl = `${window.location.pathname}${window.location.search}`;
        window.history.replaceState(null, '', cleanUrl);
      }

      set({
        initialized: true,
        catalog,
        theme,
        language,
        paletteMode,
        showSymbols,
        animSpeed,
        faceShrink,
        stickerShrink,
        eyeW,
        onboardingCompleted,
        completedLessonIds,
        completedDrillIds,
        tourOpen: !onboardingCompleted && !validShare && !cloudLoc,
        tourStep: 1,
        savedRecords: allSaved,
        bestRecords: allBest,
        customMacros: loadedMacros,
      });

      if (activeScene) {
        activeScene.setTheme(theme);
        activeScene.setPaletteMode(paletteMode);
        activeScene.setShowSymbols(showSymbols);
        activeScene.setAnimSpeed(animSpeed);
        activeScene.setFaceShrink(faceShrink);
        activeScene.setStickerShrink(stickerShrink);
        activeScene.setEyeW(eyeW);
      }

      if (cloudLoc) {
        const loaded = await get().loadFromCloud(cloudLoc.id, cloudLoc.editToken);
        if (!loaded) {
          await get().loadPuzzle(initialFile);
        }
      } else if (validShare) {
        await get().enterReplay(
          validShare.puzzleFile,
          validShare.moves,
          'share',
          validShare.scrambleCount,
          validShare.moves.length,
        );
      } else {
        await get().loadPuzzle(initialFile);
      }
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  async loadPuzzle(file) {
    // If switching puzzle directly from the TopHud picker while in Formula Sandbox, Learn Mode, or Replay Mode, exit cleanly first.
    if (get().mode !== 'free' || get().replayActive) {
      stopFormulaPlayTimer();
      stopLearnDemoTimer();
      freePlayBackup = null;
      sandboxDef = null;
      sandboxState = null;
      learnDef = null;
      learnState = null;
      replayDef = null;
      replayState = null;
      clearShareHashFromUrl();
      activeScene?.setForcedTwistTarget(null);
      activeScene?.setDiffOverlay(null);
      activeScene?.setHighlightedStickers([]);
      set({
        mode: 'free',
        activeDrawer: 'none',
        macroDrawerOpen: false,
        shareModalOpen: false,
        replayActive: false,
        replayPuzzleFile: '',
        replayMoves: [],
        replayStep: 0,
        replayPlaying: false,
        replayScrambleCount: undefined,
        formulaPlaying: false,
        formulaFollowAlong: false,
        formulaFollowDone: false,
        learnDemoPlaying: false,
        drillDemoPlaying: false,
      });
      syncSceneSidebarOffset('none', get().narrowScreen);
    }

    // Flush any pending save for the outgoing puzzle before switching.
    await puzzleSaver.flush();
    cancelCloudAutoSync();
    cloudDirty = false;

    const catalog = get().catalog;
    const idx = Math.max(0, catalog.findIndex((c) => c.file === file));

    set({
      loading: true,
      error: null,
      resultSummary: null,
      pickerOpen: false,
      setupPhase: 'idle',
      setupMoves: [],
      macroRecording: false,
      macroRecordedMoves: [],
      coachOpen: false,
      coachHint: null,
      cloudSaveId: null,
      cloudCanEdit: false,
      cloudEditToken: null,
      cloudSyncStatus: 'idle',
      cloudLastSyncedAt: null,
      cloudError: null,
    });
    activeScene?.setForcedTwistTarget(null);

    try {
      const [def, saved] = await Promise.all([
        loadCachedPuzzleDef(file),
        loadPuzzleRecord(file),
      ]);

      let state: PuzzleState;
      let scrambleMode: ScrambleMode = 'none';
      let elapsedMs = 0;
      let hasActiveFullScramble = false;

      if (saved && saved.state.stickers.length === def.nStickers) {
        state = PuzzleState.deserialize(def, saved.state);
        scrambleMode = saved.scrambleMode;
        elapsedMs = saved.elapsedMs;
        hasActiveFullScramble = saved.hasActiveFullScramble && !state.isSolved();
      } else {
        state = new PuzzleState(def);
      }

      activeDef = def;
      activeState = state;

      // Reset puzzle-specific filters/finder on puzzle switch.
      const paletteMode = get().paletteMode;
      const faceColorHexes = computeFaceColorHexes(def, paletteMode);
      const maxSlices = computeMaxSlices(def);
      const availableColorCounts = getAvailableColorCounts(def);

      if (activeScene) {
        activeScene.loadPuzzle(def, state);
        activeScene.setFilterMask(null);
        activeScene.setPulsingCubies([]);
      }

      lastActivityTime = Date.now();
      const isSolved = state.isSolved();
      const startTimerNow = hasActiveFullScramble && !isSolved && !(typeof document !== 'undefined' && document.hidden);

      set({
        puzzleIndex: idx,
        activePuzzleFile: file,
        loading: false,
        error: null,
        scrambleMode,
        fullScrambleCount: def.fullScramble,
        elapsedMs,
        hasActiveFullScramble,
        timerRunning: startTimerNow,
        timerPausedReason: hasActiveFullScramble && !startTimerNow ? 'hidden' : 'none',
        activeSliceMask: 1,
        maxSlices,
        availableColorCounts,
        nFaces: def.nFaces,
        faceColorHexes,
        filterColorCounts: [],
        filterUnsolvedOnly: false,
        finderOpen: false,
        finderColors: [],
        matchedCubies: [],
        moveCount: state.getMoveCount(),
        canUndo: state.canUndo(),
        canRedo: state.canRedo(),
        isSolved,
        checkpoints: [...state.getCheckpoints()],
        progressBreakdown: computeProgressBreakdown(def, state.stickers),
        cellStates: activeScene ? activeScene.getCellScreenStates() : [],
      });

      scheduleSavePrefs(get());
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  setNarrowScreen(narrow) {
    const changed = get().narrowScreen !== narrow;
    if (changed) {
      set({ narrowScreen: narrow, ...(narrow ? {} : { mobileSheetExpanded: false }) });
    }
    syncSceneSidebarOffset(get().activeDrawer, narrow);
  },

  syncViewportOffsets() {
    syncSceneSidebarOffset(get().activeDrawer, get().narrowScreen);
  },

  setMobileSheetExpanded(expanded) {
    set({ mobileSheetExpanded: expanded });
  },

  setCellNavCollapsed(collapsed) {
    set({ cellNavCollapsed: collapsed });
  },

  setSelectedTouchTarget(target) {
    set({ selectedTouchTarget: target });
  },

  clearTouchSelection() {
    activeScene?.setSelectedTouchTarget(null);
    activeScene?.setHoveredSticker(-1, -1);
    set({ selectedTouchTarget: null });
  },

  commitTouchTwist(dir) {
    const s = get();
    const target = s.selectedTouchTarget;
    if (!target || !activeScene) return;
    if (s.replayActive) {
      s.clearTouchSelection();
      return;
    }
    if (s.mode === 'formulas') {
      const allowed = s.checkFollowAlongTwist(target.grip, dir, target.sliceMask);
      if (!allowed) return;
    }
    const ok = activeScene.commitSelectedTouchTwist(dir);
    activeScene.setHoveredSticker(-1, -1);
    set({ selectedTouchTarget: null });
    if (ok) {
      get().onTwistCommitted({ grip: target.grip, dir, sliceMask: target.sliceMask });
    }
  },

  setFps(fps) {
    set({ fps });
  },

  setMode(mode) {
    const prevMode = get().mode;
    if (prevMode === mode) {
      const sameDrawer: DrawerType =
        mode === 'learn' ? 'learn' : mode === 'formulas' ? 'formulas' : 'none';
      if (get().activeDrawer !== sameDrawer) {
        set({ activeDrawer: sameDrawer, bookmarksOpen: false });
        syncSceneSidebarOffset(sameDrawer, get().narrowScreen);
      }
      return;
    }

    // Returning to Free-play restores snapshot untouched.
    if (mode === 'free') {
      restoreFreePlayFromBackup();
      set({
        mode: 'free',
        activeDrawer: 'none',
        mobileSheetExpanded: false,
        macroDrawerOpen: false,
        bookmarksOpen: false,
        selectedTouchTarget: null,
      });
      activeScene?.setSelectedTouchTarget(null);
      syncSceneSidebarOffset('none', get().narrowScreen);
      if (get().tourOpen) applyTourStepSpotlight(get().tourStep, true);
      return;
    }

    // Ensure Free-play is backed up when entering either Learn or Formulas from Free-play.
    captureFreePlayBackupIfNeeded();
    // Auto-reset Free-mode-only P2 helpers (setup, macro recording, macro drawer, coach).
    activeScene?.setForcedTwistTarget(null);
    activeScene?.setPulsingCubies([]);
    set({
      setupPhase: 'idle',
      setupMoves: [],
      macroDrawerOpen: false,
      macroRecording: false,
      macroRecordedMoves: [],
      coachOpen: false,
      coachHint: null,
    });

    if (mode === 'formulas') {
      stopLearnDemoTimer();
      set({
        mode: 'formulas',
        activeDrawer: 'formulas',
        mobileSheetExpanded: false,
        bookmarksOpen: false,
        pickerOpen: false,
        finderOpen: false,
        timerRunning: false,
        learnDemoPlaying: false,
        drillDemoPlaying: false,
        selectedTouchTarget: null,
      });
      activeScene?.setSelectedTouchTarget(null);
      syncSceneSidebarOffset('formulas', get().narrowScreen);
      void get().selectFormula(get().activeFormulaId);
      return;
    }

    // Entering Learn mode (from Free-play or Formulas).
    stopFormulaPlayTimer();
    activeScene?.setForcedTwistTarget(null);
    activeScene?.setDiffOverlay(null);
    activeScene?.setHighlightedStickers([]);
    set({
      mode: 'learn',
      activeDrawer: 'learn',
      mobileSheetExpanded: false,
      bookmarksOpen: false,
      pickerOpen: false,
      timerRunning: false,
      formulaPlaying: false,
      formulaFollowAlong: false,
      formulaFollowDone: false,
      selectedTouchTarget: null,
    });
    activeScene?.setSelectedTouchTarget(null);
    syncSceneSidebarOffset('learn', get().narrowScreen);

    // Hydrate the active lesson step, active drill, or default preview cube.
    const s = get();
    if (s.learnTab === 'drills' && s.activeDrillId) {
      void get().openDrill(s.activeDrillId, s.activeDrillInstance?.variantSeed ?? undefined);
    } else if (s.learnTab === 'courses' && s.activeLessonId) {
      void get().openLesson(s.activeLessonId, s.activeStepIndex);
    } else if (activeDef && activeState) {
      // Show a clean solved 3^4 cube (or current puzzle) while browsing module list.
      const defaultLessonFile = CURRICULUM_MODULES[0].puzzleFile;
      void (async () => {
        const def = await loadCachedPuzzleDef(defaultLessonFile);
        if (get().mode !== 'learn' || get().activeLessonId || get().activeDrillId) return;
        const st = new PuzzleState(def);
        learnDef = def;
        learnState = st;
        activeScene?.loadPuzzle(def, st, false);
        activeScene?.setFilterMask(null);
        activeScene?.setPulsingCubies([]);
        set({
          activePuzzleFile: defaultLessonFile,
          faceColorHexes: computeFaceColorHexes(def, get().paletteMode),
          availableColorCounts: getAvailableColorCounts(def),
          nFaces: def.nFaces,
          maxSlices: computeMaxSlices(def),
          activeSliceMask: 1,
          filterColorCounts: [],
          filterUnsolvedOnly: false,
          finderOpen: false,
          finderColors: [],
          matchedCubies: [],
          moveCount: 0,
          canUndo: false,
          canRedo: false,
          isSolved: true,
          progressBreakdown: computeProgressBreakdown(def, st.stickers),
          cellStates: activeScene ? activeScene.getCellScreenStates() : [],
        });
      })();
    }
  },

  openSettings() {
    const current = get().activeDrawer;
    const next: DrawerType = current === 'settings' ? 'none' : 'settings';
    if (current === 'macros' && !get().coachOpen) {
      activeScene?.setForcedTwistTarget(null);
    }
    set({ activeDrawer: next, mobileSheetExpanded: false, macroDrawerOpen: false, bookmarksOpen: false });
    syncSceneSidebarOffset(next, get().narrowScreen);
  },

  closeDrawer() {
    const drawer = get().activeDrawer;
    if (drawer === 'macros') {
      if (!get().coachOpen) {
        activeScene?.setForcedTwistTarget(null);
      }
      set({ activeDrawer: 'none', mobileSheetExpanded: false, macroDrawerOpen: false });
      syncSceneSidebarOffset('none', get().narrowScreen);
      return;
    }
    if ((drawer === 'formulas' || drawer === 'learn') && get().mode !== 'free') {
      restoreFreePlayFromBackup();
      set({ activeDrawer: 'none', mobileSheetExpanded: false, macroDrawerOpen: false, mode: 'free' });
      syncSceneSidebarOffset('none', get().narrowScreen);
      if (get().tourOpen) applyTourStepSpotlight(get().tourStep, true);
      return;
    }
    const nextMode: AppMode = drawer === 'learn' || drawer === 'formulas' ? 'free' : get().mode;
    set({ activeDrawer: 'none', mobileSheetExpanded: false, macroDrawerOpen: false, mode: nextMode });
    syncSceneSidebarOffset('none', get().narrowScreen);
  },

  setPickerOpen(open) {
    set({ pickerOpen: open, bookmarksOpen: false });
  },

  setBookmarksOpen(open) {
    set({ bookmarksOpen: open });
  },

  setTheme(theme) {
    set({ theme });
    activeScene?.setTheme(theme);
    scheduleSavePrefs(get());
  },

  setLanguage(language) {
    void i18n.changeLanguage(language);
    set({ language });
    scheduleSavePrefs(get());
  },

  setPaletteMode(paletteMode) {
    activeScene?.setPaletteMode(paletteMode);
    const curDef = getCurrentDefAndState().def;
    const faceColorHexes = computeFaceColorHexes(curDef, paletteMode);
    const formulaFaceColors = computeFaceColorHexes(sandboxDef, paletteMode);
    set({
      paletteMode,
      faceColorHexes,
      formulaFaceColors,
      cellStates: activeScene ? activeScene.getCellScreenStates() : get().cellStates,
    });
    scheduleSavePrefs(get());
  },

  setShowSymbols(showSymbols) {
    set({ showSymbols });
    activeScene?.setShowSymbols(showSymbols);
    scheduleSavePrefs(get());
  },

  setAnimSpeed(animSpeed) {
    set({ animSpeed });
    activeScene?.setAnimSpeed(animSpeed);
    scheduleSavePrefs(get());
  },

  setFaceShrink(val) {
    const clamped = Math.max(0.2, Math.min(1.0, val));
    set({ faceShrink: clamped });
    activeScene?.setFaceShrink(clamped);
    scheduleSavePrefs(get());
  },

  setStickerShrink(val) {
    const clamped = Math.max(0.2, Math.min(1.0, val));
    set({ stickerShrink: clamped });
    activeScene?.setStickerShrink(clamped);
    scheduleSavePrefs(get());
  },

  setEyeW(val) {
    const clamped = Math.max(1.05, Math.min(5.0, val));
    set({ eyeW: clamped });
    activeScene?.setEyeW(clamped);
    scheduleSavePrefs(get());
  },

  resetVisualDefaults() {
    const { faceShrink, stickerShrink, eyeW, animSpeed, paletteMode, showSymbols } =
      DEFAULT_PREFERENCES;
    activeScene?.setFaceShrink(faceShrink);
    activeScene?.setStickerShrink(stickerShrink);
    activeScene?.setEyeW(eyeW);
    activeScene?.setAnimSpeed(animSpeed);
    activeScene?.setPaletteMode(paletteMode);
    activeScene?.setShowSymbols(showSymbols);
    set({
      faceShrink,
      stickerShrink,
      eyeW,
      animSpeed,
      paletteMode,
      showSymbols,
      faceColorHexes: computeFaceColorHexes(activeDef, paletteMode),
      cellStates: activeScene ? activeScene.getCellScreenStates() : get().cellStates,
    });
    scheduleSavePrefs(get());
  },

  syncDerivedState() {
    const { def, state } = getCurrentDefAndState();
    if (!def || !state) return;
    const s = get();
    const matched = applySceneFilterAndFinder(
      s.filterColorCounts,
      s.filterUnsolvedOnly,
      s.finderOpen,
      s.finderColors,
      s.finderExact,
    );
    const nextCoachHint = recomputeAndSyncCoach(false);
    set({
      moveCount: state.getMoveCount(),
      canUndo: state.canUndo(),
      canRedo: state.canRedo(),
      isSolved: state.isSolved(),
      checkpoints: [...state.getCheckpoints()],
      progressBreakdown: computeProgressBreakdown(def, state.stickers),
      matchedCubies: matched,
      ...(s.coachOpen && s.mode === 'free' ? { coachHint: nextCoachHint } : {}),
    });
  },

  onTwistCommitted(move) {
    const prev = get();
    if (prev.mode === 'formulas' || prev.replayActive) return;

    if (prev.mode === 'learn') {
      if (!learnDef || !learnState) return;
      const isSolved = learnState.isSolved();
      const matched = applySceneFilterAndFinder(
        prev.filterColorCounts,
        prev.filterUnsolvedOnly,
        prev.finderOpen,
        prev.finderColors,
        prev.finderExact,
      );

      if (prev.learnTab === 'drills' && prev.activeDrillId) {
        const drill = getDrillById(prev.activeDrillId);
        const nextMovesUsed = prev.drillMovesUsed + 1;
        const alreadyCompleted = prev.completedDrillIds.includes(prev.activeDrillId);
        const newlySolved = isSolved && !prev.drillSolved && !prev.drillDemoPlaying;

        const updates: Partial<AppStoreState> = {
          moveCount: learnState.getMoveCount(),
          canUndo: learnState.canUndo(),
          canRedo: learnState.canRedo(),
          isSolved,
          drillMovesUsed: nextMovesUsed,
          drillSolved: isSolved ? true : prev.drillSolved,
          progressBreakdown: computeProgressBreakdown(learnDef, learnState.stickers),
          matchedCubies: matched,
        };

        if (newlySolved && !alreadyCompleted) {
          updates.completedDrillIds = [...prev.completedDrillIds, prev.activeDrillId];
        }
        set(updates);

        if (newlySolved) {
          scheduleSavePrefs(get());
          get().showUndoToast({
            messageKey: 'tutorial:nav.drillCompleteToast',
            messageParams: {
              title: drill ? i18n.t(`tutorial:${drill.titleKey}`) : prev.activeDrillId,
              moves: nextMovesUsed,
            },
            canUndo: false,
          });
        }
        return;
      }

      // Courses mode: increment userTwistsInStep and evaluate step goal live.
      const nextCtx: StepEvalContext = {
        ...prev.learnStepCtx,
        userTwistsInStep: prev.learnStepCtx.userTwistsInStep + 1,
      };
      set({
        moveCount: learnState.getMoveCount(),
        canUndo: learnState.canUndo(),
        canRedo: learnState.canRedo(),
        isSolved,
        learnStepCtx: nextCtx,
        progressBreakdown: computeProgressBreakdown(learnDef, learnState.stickers),
        matchedCubies: matched,
      });
      evaluateCurrentLearnGoal();
      return;
    }

    if (!activeDef || !activeState) return;
    get().recordUserActivity();
    const nextUpdates = finalizeFreeModeStateAfterMove(prev);
    if (prev.tourOpen && prev.tourStep === 4 && !prev.tourDidTwist) {
      nextUpdates.tourDidTwist = true;
    }
    if (move) {
      const normalized = normalizeMove(move);
      if (prev.setupPhase === 'recording') {
        nextUpdates.setupMoves = [...prev.setupMoves, normalized];
      } else if (prev.macroRecording) {
        nextUpdates.macroRecordedMoves = [...prev.macroRecordedMoves, normalized];
      }
    }

    set(nextUpdates);
    scheduleSaveCurrentPuzzle(get());
  },

  scramble(level) {
    if (get().replayActive || !activeDef || !activeState) return;
    get().recordUserActivity();

    const prev = get();
    const snapshot = {
      serialized: activeState.serialize(),
      scrambleMode: prev.scrambleMode,
      elapsedMs: prev.elapsedMs,
      hasActiveFullScramble: prev.hasActiveFullScramble,
      timerRunning: prev.timerRunning,
    };

    const moves = activeState.scramble(level);
    activeScene?.setSelectedTouchTarget(null);
    activeScene?.syncState(true);

    const isFull = level === 'full';
    const messageKey =
      level === 'light'
        ? 'toast.scrambledLight'
        : level === 'medium'
          ? 'toast.scrambledMedium'
          : 'toast.scrambledFull';

    set({
      scrambleMode: level,
      elapsedMs: 0,
      hasActiveFullScramble: isFull,
      timerRunning: isFull,
      timerPausedReason: 'none',
      resultSummary: null,
      selectedTouchTarget: null,
    });
    get().syncDerivedState();
    scheduleSaveCurrentPuzzle(get());

    get().showUndoToast({
      messageKey,
      messageParams: { count: moves.length },
      canUndo: true,
      snapshot,
    });
  },

  resetPuzzle() {
    if (get().replayActive || !activeDef || !activeState) return;
    get().recordUserActivity();

    const prev = get();
    const snapshot = {
      serialized: activeState.serialize(),
      scrambleMode: prev.scrambleMode,
      elapsedMs: prev.elapsedMs,
      hasActiveFullScramble: prev.hasActiveFullScramble,
      timerRunning: prev.timerRunning,
    };

    activeState.reset();
    activeScene?.setSelectedTouchTarget(null);
    activeScene?.syncState(true);

    set({
      scrambleMode: 'none',
      elapsedMs: 0,
      hasActiveFullScramble: false,
      timerRunning: false,
      timerPausedReason: 'none',
      resultSummary: null,
      selectedTouchTarget: null,
    });
    get().syncDerivedState();
    scheduleSaveCurrentPuzzle(get());

    get().showUndoToast({
      messageKey: 'toast.reset',
      canUndo: true,
      snapshot,
    });
  },

  undo() {
    if (get().replayActive) return;
    if (get().selectedTouchTarget) {
      get().clearTouchSelection();
    }
    const mode = get().mode;
    if (mode === 'formulas') {
      get().formulaStepBack();
      return;
    }
    if (mode === 'learn') {
      if (!learnDef || !learnState || !learnState.canUndo()) return;
      stopLearnDemoTimer();
      set({ learnDemoPlaying: false, drillDemoPlaying: false });
      const preColors = learnState.getStickers();
      const undone = learnState.undo();
      if (undone?.kind === 'move' && activeScene) {
        activeScene.enqueueTwist(undone.move.grip, -undone.move.dir, undone.move.sliceMask, {
          skipStateUpdate: true,
          preColors,
        });
      } else {
        activeScene?.syncState(true);
      }
      get().syncDerivedState();
      evaluateCurrentLearnGoal();
      return;
    }
    if (!activeDef || !activeState) return;
    get().recordUserActivity();

    const sBefore = get();
    if (sBefore.tourOpen && sBefore.tourStep === 4 && sBefore.tourDidTwist && !sBefore.tourDidUndo) {
      set({ tourDidUndo: true });
    }

    // If a scramble/reset undo toast is active and no moves were made since, revert it!
    const toast = get().undoToast;
    if (!activeState.canUndo() && toast?.canUndo && toast.snapshot) {
      get().triggerToastUndo();
      return;
    }

    if (!activeState.canUndo()) return;
    const preColors = activeState.getStickers();
    const undone = activeState.undo();
    if (undone?.kind === 'move' && activeScene) {
      activeScene.enqueueTwist(undone.move.grip, -undone.move.dir, undone.move.sliceMask, {
        skipStateUpdate: true,
        preColors,
      });
    } else {
      activeScene?.syncState(true);
    }
    const postUndo = get();
    if (postUndo.setupPhase === 'recording' && postUndo.setupMoves.length > 0) {
      set({ setupMoves: postUndo.setupMoves.slice(0, -1) });
    } else if (postUndo.macroRecording && postUndo.macroRecordedMoves.length > 0) {
      set({ macroRecordedMoves: postUndo.macroRecordedMoves.slice(0, -1) });
    }
    get().syncDerivedState();
    scheduleSaveCurrentPuzzle(get());
  },

  redo() {
    if (get().replayActive) return;
    if (get().selectedTouchTarget) {
      get().clearTouchSelection();
    }
    const mode = get().mode;
    if (mode === 'learn') {
      if (!learnDef || !learnState || !learnState.canRedo()) return;
      const preColors = learnState.getStickers();
      const redone = learnState.redo();
      if (redone?.kind === 'move' && activeScene) {
        activeScene.enqueueTwist(redone.move.grip, redone.move.dir, redone.move.sliceMask, {
          skipStateUpdate: true,
          preColors,
        });
      } else {
        activeScene?.syncState(true);
      }
      get().syncDerivedState();
      evaluateCurrentLearnGoal();
      return;
    }
    if (!activeDef || !activeState || !activeState.canRedo()) return;
    get().recordUserActivity();

    const preColors = activeState.getStickers();
    const redone = activeState.redo();
    if (redone?.kind === 'move' && activeScene) {
      activeScene.enqueueTwist(redone.move.grip, redone.move.dir, redone.move.sliceMask, {
        skipStateUpdate: true,
        preColors,
      });
    } else {
      activeScene?.syncState(true);
    }
    get().syncDerivedState();
    scheduleSaveCurrentPuzzle(get());
  },

  saveCheckpoint(label) {
    if (!activeState) return;
    const resolvedLabel =
      label?.trim() ||
      i18n.t('common:bookmarks.defaultName', {
        index: activeState.getCheckpoints().length + 1,
      });
    const cp = activeState.saveCheckpoint(resolvedLabel);
    if (!cp) return;
    set({ checkpoints: [...activeState.getCheckpoints()] });
    scheduleSaveCurrentPuzzle(get());
    get().showUndoToast({
      messageKey: 'bookmarks.savedToast',
      messageParams: { label: cp.label },
      canUndo: false,
    });
  },

  restoreCheckpoint(id) {
    if (!activeState) return;
    const target = activeState.getCheckpoints().find((c) => c.id === id);
    if (!activeState.restoreCheckpoint(id)) return;
    activeScene?.syncState(true);
    get().syncDerivedState();
    scheduleSaveCurrentPuzzle(get());
    set({ bookmarksOpen: false });
    if (target) {
      get().showUndoToast({
        messageKey: 'bookmarks.restoredToast',
        messageParams: { label: target.label },
        canUndo: false,
      });
    }
  },

  deleteCheckpoint(id) {
    if (!activeState) return;
    if (!activeState.deleteCheckpoint(id)) return;
    set({ checkpoints: [...activeState.getCheckpoints()] });
    scheduleSaveCurrentPuzzle(get());
  },

  setActiveSliceIndex(sliceIndex) {
    const max = get().maxSlices;
    if (sliceIndex < 0 || sliceIndex >= max) return;
    set({ activeSliceMask: 1 << sliceIndex });
  },

  setActiveSliceMask(mask) {
    set({ activeSliceMask: mask === 0 ? 1 : mask });
  },

  refreshCellStates() {
    if (!activeScene) return;
    set({ cellStates: activeScene.getCellScreenStates() });
  },

  rotateFaceToCenter(faceIndex) {
    activeScene?.rotateFaceToCenter(faceIndex);
    const s = get();
    if (s.mode === 'learn' && !s.learnStepCtx.centerCellChanged) {
      set({ learnStepCtx: { ...s.learnStepCtx, centerCellChanged: true } });
      evaluateCurrentLearnGoal();
    }
    if (s.tourOpen && s.tourStep === 2) {
      setTimeout(() => applyTourStepSpotlight(2, get().tourOpen), 260);
    }
  },

  bringOuterCellToCenter() {
    activeScene?.bringOuterCellToCenter();
    const s = get();
    if (s.mode === 'learn' && !s.learnStepCtx.centerCellChanged) {
      set({ learnStepCtx: { ...s.learnStepCtx, centerCellChanged: true } });
      evaluateCurrentLearnGoal();
    }
  },

  resetView() {
    activeScene?.resetView();
  },

  toggleFilterColorCount(count) {
    const current = get().filterColorCounts;
    const exists = current.includes(count);
    const next = exists ? current.filter((c) => c !== count) : [...current, count].sort((a, b) => a - b);
    const matched = applySceneFilterAndFinder(
      next,
      get().filterUnsolvedOnly,
      get().finderOpen,
      get().finderColors,
      get().finderExact,
    );
    set({ filterColorCounts: next, matchedCubies: matched });
    if (get().mode === 'learn' && !get().learnStepCtx.filterUsed) {
      set({ learnStepCtx: { ...get().learnStepCtx, filterUsed: true } });
      evaluateCurrentLearnGoal();
    }
  },

  clearFilterColorCounts() {
    const matched = applySceneFilterAndFinder(
      [],
      get().filterUnsolvedOnly,
      get().finderOpen,
      get().finderColors,
      get().finderExact,
    );
    set({ filterColorCounts: [], matchedCubies: matched });
  },

  toggleFilterUnsolvedOnly() {
    const next = !get().filterUnsolvedOnly;
    const matched = applySceneFilterAndFinder(
      get().filterColorCounts,
      next,
      get().finderOpen,
      get().finderColors,
      get().finderExact,
    );
    set({ filterUnsolvedOnly: next, matchedCubies: matched });
    if (get().mode === 'learn' && !get().learnStepCtx.filterUsed) {
      set({ learnStepCtx: { ...get().learnStepCtx, filterUsed: true } });
      evaluateCurrentLearnGoal();
    }
  },

  resetFilters() {
    const matched = applySceneFilterAndFinder(
      [],
      false,
      get().finderOpen,
      get().finderColors,
      get().finderExact,
    );
    set({ filterColorCounts: [], filterUnsolvedOnly: false, matchedCubies: matched });
  },

  setFinderOpen(open) {
    const colors = open ? get().finderColors : get().finderColors;
    const matched = applySceneFilterAndFinder(
      get().filterColorCounts,
      get().filterUnsolvedOnly,
      open,
      colors,
      get().finderExact,
    );
    set({ finderOpen: open, matchedCubies: matched });
    if (open && get().mode === 'learn' && !get().learnStepCtx.filterUsed) {
      set({ learnStepCtx: { ...get().learnStepCtx, filterUsed: true } });
      evaluateCurrentLearnGoal();
    }
  },

  toggleFinderColor(colorIdx) {
    const current = get().finderColors;
    let next: number[];
    if (current.includes(colorIdx)) {
      next = current.filter((c) => c !== colorIdx);
    } else if (current.length < 4) {
      next = [...current, colorIdx];
    } else {
      next = [...current.slice(1), colorIdx];
    }
    const matched = applySceneFilterAndFinder(
      get().filterColorCounts,
      get().filterUnsolvedOnly,
      true,
      next,
      get().finderExact,
    );
    set({ finderOpen: true, finderColors: next, matchedCubies: matched });
    if (get().mode === 'learn' && !get().learnStepCtx.filterUsed) {
      set({ learnStepCtx: { ...get().learnStepCtx, filterUsed: true } });
      evaluateCurrentLearnGoal();
    }
  },

  clearFinderColors() {
    const matched = applySceneFilterAndFinder(
      get().filterColorCounts,
      get().filterUnsolvedOnly,
      get().finderOpen,
      [],
      get().finderExact,
    );
    set({ finderColors: [], matchedCubies: matched });
  },

  setFinderExact(exact) {
    const matched = applySceneFilterAndFinder(
      get().filterColorCounts,
      get().filterUnsolvedOnly,
      get().finderOpen,
      get().finderColors,
      exact,
    );
    set({ finderExact: exact, matchedCubies: matched });
  },

  focusOnPiece(cubieIdx) {
    const { def, state } = getCurrentDefAndState();
    if (!def || !state || !activeScene) return;
    const stickers = def.cubieToStickers[cubieIdx];
    if (!stickers || stickers.length === 0) return;

    // Pick one of the cubie's faces to bring to center; prefer a currently hidden/culled face if possible.
    const cellStates = activeScene.getCellScreenStates();
    let targetFace = def.sticker2face[stickers[0]];
    let maxW = -Infinity;
    for (const s of stickers) {
      const f = def.sticker2face[s];
      const w = cellStates[f]?.w ?? -999;
      if (w > maxW) {
        maxW = w;
        targetFace = f;
      }
    }
    activeScene.rotateFaceToCenter(targetFace);
  },

  showUndoToast(opts) {
    if (toastTimerId !== null) clearTimeout(toastTimerId);
    const id = seqCounter++;
    const duration = opts.canUndo ? UNDO_TOAST_DURATION_MS : 2600;
    set({
      undoToast: {
        ...opts,
        id,
        expiresAt: Date.now() + duration,
      },
    });
    toastTimerId = setTimeout(() => {
      toastTimerId = null;
      if (get().undoToast?.id === id) {
        set({ undoToast: null });
      }
    }, duration);
  },

  triggerToastUndo() {
    const toast = get().undoToast;
    if (!toast?.canUndo || !toast.snapshot || !activeDef) return;
    if (toastTimerId !== null) {
      clearTimeout(toastTimerId);
      toastTimerId = null;
    }

    const snap = toast.snapshot;
    activeState = PuzzleState.deserialize(activeDef, snap.serialized);
    if (activeScene) {
      activeScene.loadPuzzle(activeDef, activeState, true);
    }

    set({
      scrambleMode: snap.scrambleMode,
      elapsedMs: snap.elapsedMs,
      hasActiveFullScramble: snap.hasActiveFullScramble,
      timerRunning: snap.timerRunning && !activeState.isSolved(),
      timerPausedReason: 'none',
      resultSummary: null,
      undoToast: null,
    });
    get().syncDerivedState();
    scheduleSaveCurrentPuzzle(get());

    get().showUndoToast({
      messageKey: 'toast.restoredPrevious',
      canUndo: false,
    });
  },

  dismissUndoToast() {
    if (toastTimerId !== null) {
      clearTimeout(toastTimerId);
      toastTimerId = null;
    }
    set({ undoToast: null });
  },

  showPointerTooltip(x, y, messageKey) {
    if (tooltipTimerId !== null) clearTimeout(tooltipTimerId);
    const id = seqCounter++;
    set({ pointerTooltip: { x, y, messageKey, id } });
    tooltipTimerId = setTimeout(() => {
      tooltipTimerId = null;
      if (get().pointerTooltip?.id === id) {
        set({ pointerTooltip: null });
      }
    }, POINTER_TOOLTIP_DURATION_MS);
  },

  dismissPointerTooltip() {
    if (tooltipTimerId !== null) {
      clearTimeout(tooltipTimerId);
      tooltipTimerId = null;
    }
    set({ pointerTooltip: null });
  },

  dismissResultModal() {
    set({ resultSummary: null });
  },

  recordUserActivity() {
    lastActivityTime = Date.now();
    const s = get();
    if (
      s.hasActiveFullScramble &&
      !s.timerRunning &&
      !s.isSolved &&
      s.timerPausedReason === 'idle' &&
      !(typeof document !== 'undefined' && document.hidden)
    ) {
      lastTickMs = Date.now();
      set({ timerRunning: true, timerPausedReason: 'none' });
    }
  },

  handleVisibilityChange(hidden) {
    const s = get();
    if (s.mode !== 'free' || !s.hasActiveFullScramble || s.isSolved) return;
    if (hidden) {
      set({ timerRunning: false, timerPausedReason: 'hidden' });
    } else {
      lastActivityTime = Date.now();
      lastTickMs = Date.now();
      set({ timerRunning: true, timerPausedReason: 'none' });
    }
  },

  // ---- Onboarding Tour ----

  startTour() {
    if (get().mode !== 'free') {
      restoreFreePlayFromBackup();
      set({ mode: 'free', activeDrawer: 'none', macroDrawerOpen: false });
      syncSceneSidebarOffset('none', get().narrowScreen);
    } else if (get().activeDrawer !== 'none') {
      set({ activeDrawer: 'none', macroDrawerOpen: false });
      syncSceneSidebarOffset('none', get().narrowScreen);
    }
    set({
      tourOpen: true,
      tourStep: 1,
      tourDidRotateCenter: false,
      tourDidTwist: false,
      tourDidUndo: false,
    });
    applyTourStepSpotlight(1, true);
  },

  setTourStep(step) {
    const clamped = Math.max(1, Math.min(4, step));
    set({ tourStep: clamped });
    applyTourStepSpotlight(clamped, get().tourOpen);
  },

  notifyTourCellClicked() {
    const s = get();
    if (s.tourOpen && s.tourStep === 3 && !s.tourDidRotateCenter) {
      set({ tourDidRotateCenter: true });
    }
  },

  completeTour() {
    applyTourStepSpotlight(1, false);
    set({ tourOpen: false, onboardingCompleted: true });
    scheduleSavePrefs(get());
  },

  skipTour() {
    applyTourStepSpotlight(1, false);
    set({ tourOpen: false, onboardingCompleted: true });
    scheduleSavePrefs(get());
  },

  // ---- Formula Sandbox ----

  setFormulaCategory(formulaCategory) {
    set({ formulaCategory });
  },

  async selectFormula(id) {
    const formula = getFormulaById(id) ?? FORMULAS[0];
    stopFormulaPlayTimer();
    set({
      activeFormulaId: formula.id,
      formulaLoading: true,
      formulaPlaying: false,
      formulaFollowAlong: false,
      formulaFollowDone: false,
    });

    try {
      const def = await loadCachedPuzzleDef(formula.targetPuzzle);
      // Bail if user already left formulas mode while loading.
      if (get().mode !== 'formulas') {
        set({ formulaLoading: false });
        return;
      }

      const prevFile = sandboxDef ? get().activePuzzleFile : null;
      const isInverse = get().formulaInverse;
      const moves = isInverse ? invertMoves(formula.moves) : [...formula.moves];
      const diffResult = computeFormulaDiff(def, formula.moves, isInverse);
      const state = new PuzzleState(def, diffResult.afterState);

      sandboxDef = def;
      sandboxState = state;

      if (activeScene) {
        if (prevFile !== formula.targetPuzzle || activeScene.getPuzzleDef() !== def) {
          activeScene.loadPuzzle(def, state, false);
        } else {
          activeScene.setDisplayState(state, true);
        }
      }

      const faceColorHexes = computeFaceColorHexes(def, get().paletteMode);
      set({
        activePuzzleFile: formula.targetPuzzle,
        formulaLoading: false,
        formulaMoves: moves,
        formulaDiff: diffResult,
        // Land on After view so diff arrows & focused pieces shine immediately!
        formulaStep: moves.length,
        formulaFaceColors: faceColorHexes,
        faceColorHexes,
        nFaces: def.nFaces,
        maxSlices: computeMaxSlices(def),
        activeSliceMask: 1,
        moveCount: moves.length,
        isSolved: state.isSolved(),
        progressBreakdown: computeProgressBreakdown(def, state.stickers),
        cellStates: activeScene ? activeScene.getCellScreenStates() : [],
      });
      syncSandboxSceneOverlays();
    } catch (err) {
      set({
        formulaLoading: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  setFormulaDiffFocus(formulaDiffFocus) {
    set({ formulaDiffFocus });
    syncSandboxSceneOverlays();
  },

  setFormulaShowArrows(formulaShowArrows) {
    set({ formulaShowArrows });
    syncSandboxSceneOverlays();
  },

  setFormulaInverse(formulaInverse) {
    const formula = getFormulaById(get().activeFormulaId);
    if (!formula || !sandboxDef) {
      set({ formulaInverse });
      return;
    }
    stopFormulaPlayTimer();
    const moves = formulaInverse ? invertMoves(formula.moves) : [...formula.moves];
    const diffResult = computeFormulaDiff(sandboxDef, formula.moves, formulaInverse);
    const nextStep = get().formulaStep === 0 ? 0 : moves.length;
    const targetStickers = nextStep === 0 ? diffResult.beforeState : diffResult.afterState;
    sandboxState = new PuzzleState(sandboxDef, targetStickers);
    activeScene?.setDisplayState(sandboxState, true);

    set({
      formulaInverse,
      formulaMoves: moves,
      formulaDiff: diffResult,
      formulaStep: nextStep,
      formulaPlaying: false,
      formulaFollowAlong: false,
      formulaFollowDone: false,
      activeSliceMask: 1,
    });
    syncSandboxSceneOverlays();
  },

  setFormulaSlowMo(formulaSlowMo) {
    set({ formulaSlowMo });
  },

  setFormulaStep(step, options = {}) {
    if (!sandboxDef) return;
    const moves = get().formulaMoves;
    const clamped = Math.max(0, Math.min(moves.length, step));
    const currentStep = get().formulaStep;
    const animate = options.animate ?? false;

    if (!animate || Math.abs(clamped - currentStep) !== 1 || !activeScene) {
      const targetStickers = applyMoves(sandboxDef, sandboxDef.createSolvedState(), moves.slice(0, clamped));
      sandboxState = new PuzzleState(sandboxDef, targetStickers);
      activeScene?.setDisplayState(sandboxState, true);
      set({ formulaStep: clamped });
      syncSandboxSceneOverlays();
      return;
    }

    const durationMs = get().formulaSlowMo ? 680 : 280;
    if (clamped === currentStep + 1) {
      const m = moves[currentStep];
      const preColors = sandboxState ? sandboxState.getStickers() : sandboxDef.createSolvedState();
      if (!sandboxState) sandboxState = new PuzzleState(sandboxDef, preColors);
      activeScene.enqueueTwist(m.grip, m.dir, m.sliceMask, { preColors, durationMs });
      set({ formulaStep: clamped });
    } else {
      // Step backward smoothly
      const m = moves[currentStep - 1];
      const preColors = sandboxState ? sandboxState.getStickers() : sandboxDef.createSolvedState();
      if (!sandboxState) sandboxState = new PuzzleState(sandboxDef, preColors);
      activeScene.enqueueTwist(m.grip, -m.dir, m.sliceMask, { preColors, durationMs });
      set({ formulaStep: clamped });
    }
    syncSandboxSceneOverlays();
  },

  formulaStepForward() {
    const { formulaStep, formulaMoves } = get();
    if (formulaStep >= formulaMoves.length) return;
    get().setFormulaStep(formulaStep + 1, { animate: true });
  },

  formulaStepBack() {
    const { formulaStep } = get();
    if (formulaStep <= 0) return;
    get().setFormulaStep(formulaStep - 1, { animate: true });
  },

  formulaReset() {
    stopFormulaPlayTimer();
    set({ formulaPlaying: false, formulaFollowDone: false });
    get().setFormulaStep(0, { animate: false });
    if (get().formulaFollowAlong) {
      const next = get().formulaMoves[0];
      if (next) set({ activeSliceMask: next.sliceMask === 0 ? 1 : next.sliceMask });
      syncSandboxSceneOverlays();
    }
  },

  setFormulaPlaying(formulaPlaying) {
    if (formulaPlaying) {
      // Exit follow-along when auto-playing.
      if (get().formulaFollowAlong) {
        set({ formulaFollowAlong: false, formulaFollowDone: false });
      }
      if (get().formulaStep >= get().formulaMoves.length) {
        get().setFormulaStep(0, { animate: false });
      }
      set({ formulaPlaying: true });
      scheduleNextFormulaPlayTick();
    } else {
      stopFormulaPlayTimer();
      set({ formulaPlaying: false });
    }
  },

  setFormulaFollowAlong(on) {
    stopFormulaPlayTimer();
    if (on) {
      preFollowAlongSliceMask = get().activeSliceMask;
      const first = get().formulaMoves[0];
      const initialMask = first ? (first.sliceMask === 0 ? 1 : first.sliceMask) : 1;
      set({
        formulaPlaying: false,
        formulaFollowAlong: true,
        formulaFollowDone: false,
        activeSliceMask: initialMask,
      });
      get().setFormulaStep(0, { animate: false });
      // Focus the first step's face slightly toward center so it's unmistakable.
      if (first && sandboxDef && activeScene) {
        activeScene.rotateFaceToCenter(sandboxDef.grip2face[first.grip], 380);
      }
      syncSandboxSceneOverlays();
    } else {
      set({
        formulaFollowAlong: false,
        formulaFollowDone: false,
        activeSliceMask: preFollowAlongSliceMask,
      });
      syncSandboxSceneOverlays();
    }
  },

  checkFollowAlongTwist(grip, dir, sliceMask) {
    const s = get();
    if (s.mode !== 'formulas') return true;
    if (!s.formulaFollowAlong || s.formulaFollowDone) {
      // Outside follow-along, disallow free twisting on the sandbox canvas so step state stays exact.
      return false;
    }
    const expected = s.formulaMoves[s.formulaStep];
    if (!expected || !sandboxDef) return false;

    const normSlice = sliceMask === 0 ? 1 : sliceMask;
    const expSlice = expected.sliceMask === 0 ? 1 : expected.sliceMask;
    const matched = grip === expected.grip && dir === expected.dir && normSlice === expSlice;

    if (matched) {
      const nextStep = s.formulaStep + 1;
      const done = nextStep >= s.formulaMoves.length;
      const nextMove = !done ? s.formulaMoves[nextStep] : null;
      set({
        formulaStep: nextStep,
        formulaFollowDone: done,
        activeSliceMask: nextMove ? (nextMove.sliceMask === 0 ? 1 : nextMove.sliceMask) : s.activeSliceMask,
      });
      // Update forced target after twist animation starts so the user immediately sees the next move.
      setTimeout(() => {
        if (useAppStore.getState().mode === 'formulas') {
          syncSandboxSceneOverlays();
          if (done) {
            const formula = getFormulaById(s.activeFormulaId);
            useAppStore.getState().showUndoToast({
              messageKey: 'formulas:followAlongDone',
              messageParams: {
                name: formula ? i18n.t(`formulas:${formula.titleKey}`) : s.activeFormulaId,
                total: s.formulaMoves.length,
              },
              canUndo: false,
            });
          } else if (nextMove && sandboxDef && activeScene) {
            const nextFace = sandboxDef.grip2face[nextMove.grip];
            const cellStates = activeScene.getCellScreenStates();
            if (cellStates[nextFace]?.status === 'culled') {
              activeScene.rotateFaceToCenter(nextFace, 360);
            }
          }
        }
      }, 280);
      return true;
    }

    // Wrong move: reject gently with a hint toast!
    const cellFace = sandboxDef.grip2face[expected.grip];
    const cellName =
      sandboxDef.nFaces === 8 && cellFace >= 0 && cellFace < 8
        ? i18n.t(`puzzle:hypercubeColors.${cellFace}`)
        : i18n.t('puzzle:genericColor', { index: cellFace + 1 });
    const dirLabel = expected.dir >= 0 ? i18n.t('formulas:dirCW') : i18n.t('formulas:dirCCW');
    get().showUndoToast({
      messageKey: 'formulas:followAlongWrong',
      messageParams: {
        cell: cellName,
        layer: getFormulaSliceIndex(expected),
        dir: dirLabel,
      },
      canUndo: false,
    });
    return false;
  },

  // ---- Learn Mode & Micro-Drills ----

  setLearnTab(tab) {
    stopLearnDemoTimer();
    set({ learnTab: tab, learnDemoPlaying: false, drillDemoPlaying: false });
    if (get().mode !== 'learn') return;
    if (tab === 'drills') {
      const activeId = get().activeDrillId;
      if (activeId) {
        void get().openDrill(activeId, get().activeDrillInstance?.variantSeed ?? undefined);
      }
    } else {
      const activeId = get().activeLessonId;
      if (activeId) {
        void get().openLesson(activeId, get().activeStepIndex);
      }
    }
  },

  async openLesson(lessonId, stepIndex = 0) {
    const lesson = getLessonById(lessonId);
    if (!lesson) return;
    stopLearnDemoTimer();
    const clampedIdx = Math.max(0, Math.min(lesson.steps.length - 1, stepIndex));
    const step = lesson.steps[clampedIdx];
    const targetFile = step.puzzleFile ?? lesson.puzzleFile;

    set({
      learnTab: 'courses',
      activeLessonId: lessonId,
      activeStepIndex: clampedIdx,
      learnDemoPlaying: false,
      learnLoading: true,
    });

    try {
      const def = await loadCachedPuzzleDef(targetFile);
      if (get().mode !== 'learn' || get().activeLessonId !== lessonId || get().activeStepIndex !== clampedIdx) {
        set({ learnLoading: false });
        return;
      }

      const prevDef = learnDef;
      const startStickers = applyMoves(def, def.createSolvedState(), step.setupMoves);
      const state = new PuzzleState(def, startStickers);
      learnDef = def;
      learnState = state;

      if (activeScene) {
        activeScene.setForcedTwistTarget(null);
        activeScene.setDiffOverlay(null);
        activeScene.setHighlightedStickers([]);
        if (prevDef !== def || activeScene.getPuzzleDef() !== def) {
          activeScene.loadPuzzle(def, state, false);
        } else {
          activeScene.setDisplayState(state, true);
        }
      }

      const focusColors = step.focusColorCounts ? [...step.focusColorCounts] : [];
      const focusUnsolved = Boolean(step.focusUnsolvedOnly);
      const ctx = createEmptyStepContext();
      const met = evaluateStepGoal(step.goal, def, state, ctx);

      applySceneFilterAndFinder(focusColors, focusUnsolved, false, [], false);

      set({
        learnLoading: false,
        activePuzzleFile: targetFile,
        faceColorHexes: computeFaceColorHexes(def, get().paletteMode),
        availableColorCounts: getAvailableColorCounts(def),
        nFaces: def.nFaces,
        maxSlices: computeMaxSlices(def),
        activeSliceMask: 1,
        filterColorCounts: focusColors,
        filterUnsolvedOnly: focusUnsolved,
        finderOpen: false,
        finderColors: [],
        matchedCubies: [],
        learnStepCtx: ctx,
        learnStepGoalMet: met,
        moveCount: 0,
        canUndo: false,
        canRedo: false,
        isSolved: state.isSolved(),
        progressBreakdown: computeProgressBreakdown(def, state.stickers),
        cellStates: activeScene ? activeScene.getCellScreenStates() : [],
      });
    } catch (err) {
      set({
        learnLoading: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  closeActiveLesson() {
    stopLearnDemoTimer();
    set({
      activeLessonId: null,
      activeStepIndex: 0,
      learnDemoPlaying: false,
      learnStepGoalMet: false,
      learnStepCtx: createEmptyStepContext(),
    });
  },

  async setLessonStep(stepIndex) {
    const lessonId = get().activeLessonId;
    if (!lessonId) return;
    await get().openLesson(lessonId, stepIndex);
  },

  resetLessonStep() {
    const lessonId = get().activeLessonId;
    if (!lessonId) return;
    void get().openLesson(lessonId, get().activeStepIndex);
  },

  watchLessonDemo() {
    const s = get();
    if (s.mode !== 'learn' || !s.activeLessonId) return;
    const lesson = getLessonById(s.activeLessonId);
    const step = lesson?.steps[s.activeStepIndex];
    if (!step || step.demoMoves.length === 0 || !learnDef) return;

    // Reset step state before running demo so animation matches step setup cleanly.
    stopLearnDemoTimer();
    const startStickers = applyMoves(learnDef, learnDef.createSolvedState(), step.setupMoves);
    const state = new PuzzleState(learnDef, startStickers);
    learnState = state;
    activeScene?.setDisplayState(state, true);
    applySceneFilterAndFinder(
      s.filterColorCounts,
      s.filterUnsolvedOnly,
      s.finderOpen,
      s.finderColors,
      s.finderExact,
    );
    set({ learnDemoPlaying: true });

    scheduleLearnMoveQueue(
      step.demoMoves,
      0,
      () => {
        if (!learnDef || !learnState) return;
        const cur = get();
        const nextCtx: StepEvalContext = {
          ...cur.learnStepCtx,
          userTwistsInStep: cur.learnStepCtx.userTwistsInStep + 1,
        };
        set({
          learnStepCtx: nextCtx,
          moveCount: learnState.getMoveCount(),
          isSolved: learnState.isSolved(),
          progressBreakdown: computeProgressBreakdown(learnDef, learnState.stickers),
        });
        evaluateCurrentLearnGoal();
      },
      () => {
        set({ learnDemoPlaying: false });
        evaluateCurrentLearnGoal();
      },
    );
  },

  stopLearnDemo() {
    stopLearnDemoTimer();
    set({ learnDemoPlaying: false, drillDemoPlaying: false });
  },

  completeActiveLesson() {
    const lessonId = get().activeLessonId;
    if (!lessonId) return;
    const lesson = getLessonById(lessonId);
    const existing = get().completedLessonIds;
    if (!existing.includes(lessonId)) {
      set({ completedLessonIds: [...existing, lessonId] });
      scheduleSavePrefs(get());
    }
    get().showUndoToast({
      messageKey: 'tutorial:nav.lessonCompleteToast',
      messageParams: {
        title: lesson ? i18n.t(`tutorial:${lesson.titleKey}`) : lessonId,
      },
      canUndo: false,
    });
  },

  openFormulaFromLearn(formulaId) {
    stopLearnDemoTimer();
    set({ activeFormulaId: formulaId, learnDemoPlaying: false, drillDemoPlaying: false });
    get().setMode('formulas');
  },

  async openDrill(drillId, seed) {
    const drill = getDrillById(drillId) ?? DRILLS[0];
    if (!drill) return;
    stopLearnDemoTimer();

    set({
      learnTab: 'drills',
      activeDrillId: drill.id,
      drillDemoPlaying: false,
      drillShowHint: false,
      learnLoading: true,
    });

    try {
      const def = await loadCachedPuzzleDef(drill.puzzleFile);
      if (get().mode !== 'learn' || get().activeDrillId !== drill.id) {
        set({ learnLoading: false });
        return;
      }

      const instance = createDrillInstance(drill, def, seed);
      const startStickers = applyMoves(def, def.createSolvedState(), instance.setupMoves);
      const state = new PuzzleState(def, startStickers);
      const prevDef = learnDef;
      learnDef = def;
      learnState = state;

      if (activeScene) {
        activeScene.setForcedTwistTarget(null);
        activeScene.setDiffOverlay(null);
        activeScene.setHighlightedStickers([]);
        if (prevDef !== def || activeScene.getPuzzleDef() !== def) {
          activeScene.loadPuzzle(def, state, false);
        } else {
          activeScene.setDisplayState(state, true);
        }
      }

      const focusColors = drill.focusColorCounts ? [...drill.focusColorCounts] : [];
      applySceneFilterAndFinder(focusColors, false, false, [], false);

      set({
        learnLoading: false,
        activeDrillInstance: instance,
        drillMovesUsed: 0,
        drillSolved: false,
        activePuzzleFile: drill.puzzleFile,
        faceColorHexes: computeFaceColorHexes(def, get().paletteMode),
        availableColorCounts: getAvailableColorCounts(def),
        nFaces: def.nFaces,
        maxSlices: computeMaxSlices(def),
        activeSliceMask: 1,
        filterColorCounts: focusColors,
        filterUnsolvedOnly: false,
        finderOpen: false,
        finderColors: [],
        matchedCubies: [],
        moveCount: 0,
        canUndo: false,
        canRedo: false,
        isSolved: state.isSolved(),
        progressBreakdown: computeProgressBreakdown(def, state.stickers),
        cellStates: activeScene ? activeScene.getCellScreenStates() : [],
      });
    } catch (err) {
      set({
        learnLoading: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  closeActiveDrill() {
    stopLearnDemoTimer();
    set({
      activeDrillId: null,
      activeDrillInstance: null,
      drillMovesUsed: 0,
      drillSolved: false,
      drillDemoPlaying: false,
      drillShowHint: false,
    });
  },

  newDrillVariant() {
    const drillId = get().activeDrillId;
    if (!drillId) return;
    const seq = get().drillVariantSeq + 1;
    const seed = (seq * 7919 + 101) % 99991;
    set({ drillVariantSeq: seq });
    void get().openDrill(drillId, seed);
  },

  resetActiveDrill() {
    const drillId = get().activeDrillId;
    if (!drillId) return;
    const seed = get().activeDrillInstance?.variantSeed ?? undefined;
    void get().openDrill(drillId, seed);
  },

  watchDrillSolution() {
    const s = get();
    if (s.mode !== 'learn' || !s.activeDrillId || !s.activeDrillInstance || !learnDef) return;
    stopLearnDemoTimer();

    const instance = s.activeDrillInstance;
    const startStickers = applyMoves(learnDef, learnDef.createSolvedState(), instance.setupMoves);
    const state = new PuzzleState(learnDef, startStickers);
    learnState = state;
    activeScene?.setDisplayState(state, true);
    applySceneFilterAndFinder(
      s.filterColorCounts,
      s.filterUnsolvedOnly,
      s.finderOpen,
      s.finderColors,
      s.finderExact,
    );
    set({ drillDemoPlaying: true, drillMovesUsed: 0, drillSolved: false });

    scheduleLearnMoveQueue(
      instance.solutionMoves,
      0,
      () => {
        if (!learnDef || !learnState) return;
        set({
          moveCount: learnState.getMoveCount(),
          isSolved: learnState.isSolved(),
          progressBreakdown: computeProgressBreakdown(learnDef, learnState.stickers),
        });
      },
      () => {
        set({ drillDemoPlaying: false });
      },
    );
  },

  setDrillShowHint(show) {
    set({ drillShowHint: show });
  },

  // ---- Conjugate Setup Helper (S · A · S⁻¹) ----

  startSetupRecording() {
    if (get().mode !== 'free') return;
    set({
      setupPhase: 'recording',
      setupMoves: [],
      macroRecording: false,
      macroRecordedMoves: [],
    });
  },

  lockSetupAndApply() {
    const s = get();
    if (s.mode !== 'free') return;
    const next = setupHelperLock({ phase: s.setupPhase, moves: s.setupMoves });
    set({ setupPhase: next.phase, setupMoves: next.moves });
  },

  undoSetupInverse() {
    const s = get();
    if (s.mode !== 'free' || s.setupPhase !== 'applying') return;
    const invMoves = invertTwistMoves(s.setupMoves);
    if (invMoves.length === 0 || !activeDef || !activeState) {
      set({ setupPhase: 'idle', setupMoves: [] });
      return;
    }

    get().recordUserActivity();
    const durationMs = Math.max(120, Math.min(260, Math.floor(2000 / Math.max(1, invMoves.length))));
    for (const m of invMoves) {
      if (activeScene) {
        activeScene.enqueueTwist(m.grip, m.dir, m.sliceMask, { durationMs });
      } else {
        activeState.move(m.grip, m.dir, m.sliceMask);
      }
    }

    const nextUpdates = finalizeFreeModeStateAfterMove(get());
    nextUpdates.setupPhase = 'idle';
    nextUpdates.setupMoves = [];
    set(nextUpdates);
    scheduleSaveCurrentPuzzle(get());

    get().showUndoToast({
      messageKey: 'toast.setupInverted',
      messageParams: { count: invMoves.length },
      canUndo: false,
    });
  },

  cancelSetup() {
    const next = setupHelperCancel();
    set({ setupPhase: next.phase, setupMoves: next.moves });
  },

  // ---- Visual Macros ----

  setMacroDrawerOpen(open) {
    const s = get();
    if (open) {
      if (s.mode !== 'free') return;
      set({
        macroDrawerOpen: true,
        activeDrawer: 'macros',
        bookmarksOpen: false,
      });
      syncSceneSidebarOffset('macros', s.narrowScreen);
    } else {
      if (!s.coachOpen) {
        activeScene?.setForcedTwistTarget(null);
      }
      const nextDrawer: DrawerType = s.activeDrawer === 'macros' ? 'none' : s.activeDrawer;
      set({
        macroDrawerOpen: false,
        activeDrawer: nextDrawer,
      });
      syncSceneSidebarOffset(nextDrawer, s.narrowScreen);
    }
  },

  startMacroRecording() {
    const s = get();
    if (s.mode !== 'free') return;
    set({
      macroRecording: true,
      macroRecordedMoves: [],
      ...(s.setupPhase === 'recording' ? { setupPhase: 'idle', setupMoves: [] } : {}),
    });
  },

  stopAndSaveMacro(name, simplify = false) {
    const s = get();
    if (!s.macroRecording) return null;
    const movesToSave =
      simplify && activeDef
        ? simplifyMoveSequence(activeDef, s.macroRecordedMoves)
        : s.macroRecordedMoves.map(normalizeMove);
    if (movesToSave.length === 0) {
      set({ macroRecording: false, macroRecordedMoves: [] });
      return null;
    }

    const macro = createCustomMacro(name, s.activePuzzleFile, movesToSave);
    const nextMacros = [macro, ...s.customMacros];
    set({
      customMacros: nextMacros,
      macroRecording: false,
      macroRecordedMoves: [],
    });
    void saveCustomMacros(nextMacros);
    get().showUndoToast({
      messageKey: 'toast.macroSaved',
      messageParams: { name: macro.name },
      canUndo: false,
    });
    return macro;
  },

  cancelMacroRecording() {
    set({ macroRecording: false, macroRecordedMoves: [] });
  },

  deleteCustomMacro(id) {
    const nextMacros = get().customMacros.filter((m) => m.id !== id);
    set({ customMacros: nextMacros });
    void saveCustomMacros(nextMacros);
  },

  applyMacro(moves, inverse = false) {
    const s = get();
    if (s.mode !== 'free' || !activeDef || !activeState || moves.length === 0) return;

    const seq = inverse ? invertTwistMoves(moves) : moves.map(normalizeMove);
    if (seq.length === 0) return;

    get().recordUserActivity();
    const durationMs = Math.max(110, Math.min(260, Math.floor(2400 / Math.max(1, seq.length))));
    for (const m of seq) {
      if (activeScene) {
        activeScene.enqueueTwist(m.grip, m.dir, m.sliceMask, { durationMs });
      } else {
        activeState.move(m.grip, m.dir, m.sliceMask);
      }
    }

    const nextUpdates = finalizeFreeModeStateAfterMove(get());
    set(nextUpdates);
    scheduleSaveCurrentPuzzle(get());

    get().showUndoToast({
      messageKey: 'toast.macroApplied',
      messageParams: { count: seq.length },
      canUndo: false,
    });
  },

  previewMacroAnchor(moves) {
    if (!activeScene || get().mode !== 'free') return;
    if (!moves || moves.length === 0) {
      activeScene.setForcedTwistTarget(null);
      return;
    }
    const grip = getMacroAnchorGrip(moves);
    if (grip === null) {
      activeScene.setForcedTwistTarget(null);
      return;
    }
    const first = moves[0];
    activeScene.setForcedTwistTarget({
      grip,
      dir: first.dir >= 0 ? 1 : -1,
      sliceMask: first.sliceMask === 0 ? 1 : first.sliceMask,
    });
  },

  // ---- Heuristic Coach ----

  setCoachOpen(open) {
    const s = get();
    if (open) {
      if (s.mode !== 'free' || !activeDef || !activeState) return;
      const hint = computeCoachHint(activeDef, activeState);
      set({
        coachOpen: true,
        coachHint: hint,
        bookmarksOpen: false,
        finderOpen: false,
      });
      if (hint.targetCubieIdx !== null) {
        activeScene?.setPulsingCubies([hint.targetCubieIdx]);
      } else {
        activeScene?.setPulsingCubies([]);
      }
    } else {
      activeScene?.setForcedTwistTarget(null);
      set({ coachOpen: false, coachHint: null });
      applySceneFilterAndFinder(
        s.filterColorCounts,
        s.filterUnsolvedOnly,
        s.finderOpen,
        s.finderColors,
        s.finderExact,
      );
    }
  },

  focusCoachTarget() {
    const hint = get().coachHint;
    if (!hint) return;
    if (hint.targetCurrentCells.length > 0 && activeScene) {
      activeScene.rotateFaceToCenter(hint.targetCurrentCells[0]);
    } else if (hint.targetCubieIdx !== null) {
      get().focusOnPiece(hint.targetCubieIdx);
    }
  },

  previewCoachSuggestedMove(show) {
    if (!activeScene || get().mode !== 'free') return;
    const move = get().coachHint?.suggestedMove;
    if (!show || !move) {
      activeScene.setForcedTwistTarget(null);
      return;
    }
    activeScene.setForcedTwistTarget({
      grip: move.grip,
      dir: move.dir >= 0 ? 1 : -1,
      sliceMask: move.sliceMask === 0 ? 1 : move.sliceMask,
    });
  },

  applyCoachSuggestedMove() {
    const s = get();
    const move = s.coachHint?.suggestedMove;
    if (s.mode !== 'free' || !move || !activeDef || !activeState) return;

    activeScene?.setForcedTwistTarget(null);
    get().recordUserActivity();
    const norm = normalizeMove(move);
    if (activeScene) {
      activeScene.enqueueTwist(norm.grip, norm.dir, norm.sliceMask);
    } else {
      activeState.move(norm.grip, norm.dir, norm.sliceMask);
    }

    const nextUpdates = finalizeFreeModeStateAfterMove(get());
    set(nextUpdates);
    scheduleSaveCurrentPuzzle(get());
  },

  openCoachRecommendedFormula() {
    const formulaId = get().coachHint?.recommendedFormulaId;
    if (!formulaId) return;
    activeScene?.setForcedTwistTarget(null);
    activeScene?.setPulsingCubies([]);
    set({
      coachOpen: false,
      coachHint: null,
      activeFormulaId: formulaId,
    });
    get().setMode('formulas');
  },

  // ---- Share Modal & Replay Mode ----

  setShareModalOpen(open) {
    set({ shareModalOpen: open, bookmarksOpen: false });
  },

  getCurrentHistoryMoves() {
    const s = get();
    if (s.replayActive) {
      return s.replayMoves.slice(0, s.replayStep).map(normalizeMove);
    }
    return activeState ? activeState.getMoves() : [];
  },

  async enterReplay(puzzleFile, moves, source, scrambleCount, initialStep) {
    stopFormulaPlayTimer();
    stopLearnDemoTimer();
    cancelCloudAutoSync();
    captureFreePlayBackupIfNeeded();

    const normalizedMoves = moves.map(normalizeMove);

    set({
      loading: true,
      error: null,
      shareModalOpen: false,
      activeDrawer: 'none',
      macroDrawerOpen: false,
      pickerOpen: false,
      bookmarksOpen: false,
      finderOpen: false,
      coachOpen: false,
      coachHint: null,
      resultSummary: null,
      setupPhase: 'idle',
      setupMoves: [],
      macroRecording: false,
      macroRecordedMoves: [],
      formulaPlaying: false,
      formulaFollowAlong: false,
      formulaFollowDone: false,
      learnDemoPlaying: false,
      drillDemoPlaying: false,
      timerRunning: false,
    });
    syncSceneSidebarOffset('none', get().narrowScreen);

    try {
      const def = await loadCachedPuzzleDef(puzzleFile);
      const clampedStep = Math.max(
        0,
        Math.min(normalizedMoves.length, initialStep ?? 0),
      );
      const startStickers = applyMoves(
        def,
        def.createSolvedState(),
        normalizedMoves.slice(0, clampedStep),
      );
      const state = new PuzzleState(def, startStickers);

      replayDef = def;
      replayState = state;

      if (activeScene) {
        activeScene.setForcedTwistTarget(null);
        activeScene.setDiffOverlay(null);
        activeScene.setHighlightedStickers([]);
        activeScene.setFilterMask(null);
        activeScene.setPulsingCubies([]);
        if (activeScene.getPuzzleDef() !== def) {
          activeScene.loadPuzzle(def, state, false);
        } else {
          activeScene.setDisplayState(state, true);
        }
      }

      const catalog = get().catalog;
      const idx = Math.max(0, catalog.findIndex((c) => c.file === puzzleFile));
      const paletteMode = get().paletteMode;

      set({
        mode: 'free',
        loading: false,
        replayActive: true,
        replayPuzzleFile: puzzleFile,
        replayMoves: normalizedMoves,
        replayStep: clampedStep,
        replayPlaying: false,
        replaySource: source,
        replayScrambleCount: scrambleCount,
        puzzleIndex: idx,
        activePuzzleFile: puzzleFile,
        maxSlices: computeMaxSlices(def),
        availableColorCounts: getAvailableColorCounts(def),
        nFaces: def.nFaces,
        faceColorHexes: computeFaceColorHexes(def, paletteMode),
        activeSliceMask: 1,
        filterColorCounts: [],
        filterUnsolvedOnly: false,
        finderColors: [],
        matchedCubies: [],
        moveCount: clampedStep,
        canUndo: clampedStep > 0,
        canRedo: clampedStep < normalizedMoves.length,
        isSolved: state.isSolved(),
        progressBreakdown: computeProgressBreakdown(def, state.stickers),
        cellStates: activeScene ? activeScene.getCellScreenStates() : [],
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  setReplayStep(step) {
    const s = get();
    if (!s.replayActive || !replayDef) return;
    const clamped = Math.max(0, Math.min(s.replayMoves.length, step));
    const targetStickers = applyMoves(
      replayDef,
      replayDef.createSolvedState(),
      s.replayMoves.slice(0, clamped),
    );
    replayState = new PuzzleState(replayDef, targetStickers);
    activeScene?.setDisplayState(replayState, true);

    set({
      replayStep: clamped,
      replayPlaying: clamped >= s.replayMoves.length ? false : s.replayPlaying,
      moveCount: clamped,
      canUndo: clamped > 0,
      canRedo: clamped < s.replayMoves.length,
      isSolved: replayState.isSolved(),
      progressBreakdown: computeProgressBreakdown(replayDef, replayState.stickers),
    });
  },

  stepReplay(delta) {
    const s = get();
    if (!s.replayActive || !replayDef || !replayState) return;
    const cur = s.replayStep;
    const moves = s.replayMoves;
    const next = cur + delta;
    if (next < 0 || next > moves.length) {
      if (delta === 1 && s.replayPlaying) {
        set({ replayPlaying: false });
      }
      return;
    }

    const durationMs = s.replaySpeed === 0.5 ? 600 : s.replaySpeed === 2 ? 150 : 300;
    const preColors = replayState.getStickers();

    if (delta === 1) {
      const m = moves[cur];
      replayState.move(m.grip, m.dir, m.sliceMask);
      activeScene?.enqueueTwist(m.grip, m.dir, m.sliceMask, {
        skipStateUpdate: true,
        preColors,
        durationMs,
      });
    } else {
      const m = moves[cur - 1];
      replayState.move(m.grip, -m.dir, m.sliceMask);
      activeScene?.enqueueTwist(m.grip, -m.dir, m.sliceMask, {
        skipStateUpdate: true,
        preColors,
        durationMs,
      });
    }

    set({
      replayStep: next,
      replayPlaying: next >= moves.length ? false : s.replayPlaying,
      moveCount: next,
      canUndo: next > 0,
      canRedo: next < moves.length,
      isSolved: replayState.isSolved(),
      progressBreakdown: computeProgressBreakdown(replayDef, replayState.stickers),
    });
  },

  toggleReplayPlaying() {
    const s = get();
    if (!s.replayActive || s.replayMoves.length === 0) return;
    if (s.replayPlaying) {
      set({ replayPlaying: false });
    } else {
      if (s.replayStep >= s.replayMoves.length) {
        get().setReplayStep(0);
      }
      set({ replayPlaying: true });
    }
  },

  setReplayPlaying(playing) {
    set({ replayPlaying: playing });
  },

  setReplaySpeed(speed) {
    set({ replaySpeed: speed });
  },

  async takeOverFromReplay() {
    const s = get();
    if (!s.replayActive || !replayDef) return;

    const def = replayDef;
    const puzzleFile = s.replayPuzzleFile || s.activePuzzleFile;
    const slice = s.replayMoves.slice(0, s.replayStep);
    const freshState = new PuzzleState(def);
    for (const m of slice) {
      freshState.applyMove(normalizeMove(m));
    }

    freePlayBackup = null;
    replayDef = null;
    replayState = null;
    cancelCloudAutoSync();
    cloudDirty = false;
    activeDef = def;
    activeState = freshState;

    if (activeScene) {
      activeScene.setForcedTwistTarget(null);
      activeScene.setDiffOverlay(null);
      activeScene.setHighlightedStickers([]);
      activeScene.setFilterMask(null);
      activeScene.setPulsingCubies([]);
      if (activeScene.getPuzzleDef() !== def) {
        activeScene.loadPuzzle(def, freshState, false);
      } else {
        activeScene.setDisplayState(freshState, true);
      }
    }

    const catalog = get().catalog;
    const idx = Math.max(0, catalog.findIndex((c) => c.file === puzzleFile));
    const paletteMode = get().paletteMode;

    set({
      mode: 'free',
      replayActive: false,
      replayPuzzleFile: '',
      replayMoves: [],
      replayStep: 0,
      replayPlaying: false,
      replayScrambleCount: undefined,
      puzzleIndex: idx,
      activePuzzleFile: puzzleFile,
      scrambleMode: 'none',
      fullScrambleCount: def.fullScramble,
      elapsedMs: 0,
      hasActiveFullScramble: false,
      timerRunning: false,
      timerPausedReason: 'none',
      resultSummary: null,
      activeSliceMask: 1,
      maxSlices: computeMaxSlices(def),
      availableColorCounts: getAvailableColorCounts(def),
      nFaces: def.nFaces,
      faceColorHexes: computeFaceColorHexes(def, paletteMode),
      filterColorCounts: [],
      filterUnsolvedOnly: false,
      finderOpen: false,
      finderColors: [],
      matchedCubies: [],
      moveCount: freshState.getMoveCount(),
      canUndo: freshState.canUndo(),
      canRedo: freshState.canRedo(),
      isSolved: freshState.isSolved(),
      checkpoints: [],
      progressBreakdown: computeProgressBreakdown(def, freshState.stickers),
      cellStates: activeScene ? activeScene.getCellScreenStates() : [],
      cloudSaveId: null,
      cloudCanEdit: false,
      cloudEditToken: null,
      cloudSyncStatus: 'idle',
      cloudLastSyncedAt: null,
      cloudError: null,
    });

    clearShareHashFromUrl();
    scheduleSaveCurrentPuzzle(get());
    scheduleSavePrefs(get());
    await puzzleSaver.flush();

    get().showUndoToast({
      messageKey: 'toast.replayTakenOver',
      messageParams: { count: slice.length },
      canUndo: false,
    });
  },

  async exitReplay() {
    clearShareHashFromUrl();
    if (freePlayBackup) {
      restoreFreePlayFromBackup();
      set({
        mode: 'free',
        activeDrawer: 'none',
        macroDrawerOpen: false,
        bookmarksOpen: false,
      });
      syncSceneSidebarOffset('none', get().narrowScreen);
      return;
    }

    // No prior Free-play backup (e.g. page opened directly from #share=): keep current puzzle in Free mode.
    const def = replayDef;
    const state = replayState;
    const puzzleFile = get().replayPuzzleFile || get().activePuzzleFile;
    replayDef = null;
    replayState = null;

    if (def && state) {
      const cleanState = new PuzzleState(def, state.getStickers());
      activeDef = def;
      activeState = cleanState;
      if (activeScene) {
        activeScene.setDisplayState(cleanState, true);
      }
      set({
        mode: 'free',
        replayActive: false,
        replayPuzzleFile: '',
        replayMoves: [],
        replayStep: 0,
        replayPlaying: false,
        replayScrambleCount: undefined,
        activePuzzleFile: puzzleFile,
        scrambleMode: 'none',
        hasActiveFullScramble: false,
        elapsedMs: 0,
        timerRunning: false,
        timerPausedReason: 'none',
        moveCount: cleanState.getMoveCount(),
        canUndo: cleanState.canUndo(),
        canRedo: cleanState.canRedo(),
        isSolved: cleanState.isSolved(),
        checkpoints: [],
        progressBreakdown: computeProgressBreakdown(def, cleanState.stickers),
      });
      return;
    }

    set({
      replayActive: false,
      replayPuzzleFile: '',
      replayMoves: [],
      replayStep: 0,
      replayPlaying: false,
      replayScrambleCount: undefined,
    });
  },

  async importMovesAndPlay(puzzleFile, moves) {
    stopFormulaPlayTimer();
    stopLearnDemoTimer();
    cancelCloudAutoSync();
    cloudDirty = false;
    freePlayBackup = null;
    sandboxDef = null;
    sandboxState = null;
    learnDef = null;
    learnState = null;
    replayDef = null;
    replayState = null;

    set({
      loading: true,
      error: null,
      shareModalOpen: false,
      activeDrawer: 'none',
      macroDrawerOpen: false,
      pickerOpen: false,
      bookmarksOpen: false,
      finderOpen: false,
      coachOpen: false,
      coachHint: null,
      resultSummary: null,
      setupPhase: 'idle',
      setupMoves: [],
      macroRecording: false,
      macroRecordedMoves: [],
      replayActive: false,
      replayPuzzleFile: '',
      replayMoves: [],
      replayStep: 0,
      replayPlaying: false,
      replayScrambleCount: undefined,
      cloudSaveId: null,
      cloudCanEdit: false,
      cloudEditToken: null,
      cloudSyncStatus: 'idle',
      cloudLastSyncedAt: null,
      cloudError: null,
    });
    syncSceneSidebarOffset('none', get().narrowScreen);

    try {
      const def = await loadCachedPuzzleDef(puzzleFile);
      const freshState = new PuzzleState(def);
      for (const m of moves) {
        freshState.applyMove(normalizeMove(m));
      }

      activeDef = def;
      activeState = freshState;

      if (activeScene) {
        activeScene.setForcedTwistTarget(null);
        activeScene.setDiffOverlay(null);
        activeScene.setHighlightedStickers([]);
        activeScene.setFilterMask(null);
        activeScene.setPulsingCubies([]);
        if (activeScene.getPuzzleDef() !== def) {
          activeScene.loadPuzzle(def, freshState, false);
        } else {
          activeScene.setDisplayState(freshState, true);
        }
      }

      const catalog = get().catalog;
      const idx = Math.max(0, catalog.findIndex((c) => c.file === puzzleFile));
      const paletteMode = get().paletteMode;

      set({
        mode: 'free',
        loading: false,
        puzzleIndex: idx,
        activePuzzleFile: puzzleFile,
        scrambleMode: 'none',
        fullScrambleCount: def.fullScramble,
        elapsedMs: 0,
        hasActiveFullScramble: false,
        timerRunning: false,
        timerPausedReason: 'none',
        activeSliceMask: 1,
        maxSlices: computeMaxSlices(def),
        availableColorCounts: getAvailableColorCounts(def),
        nFaces: def.nFaces,
        faceColorHexes: computeFaceColorHexes(def, paletteMode),
        filterColorCounts: [],
        filterUnsolvedOnly: false,
        finderColors: [],
        matchedCubies: [],
        moveCount: freshState.getMoveCount(),
        canUndo: freshState.canUndo(),
        canRedo: freshState.canRedo(),
        isSolved: freshState.isSolved(),
        checkpoints: [],
        progressBreakdown: computeProgressBreakdown(def, freshState.stickers),
        cellStates: activeScene ? activeScene.getCellScreenStates() : [],
      });

      clearShareHashFromUrl();
      scheduleSaveCurrentPuzzle(get());
      scheduleSavePrefs(get());
      await puzzleSaver.flush();

      get().showUndoToast({
        messageKey: 'toast.logImported',
        messageParams: { count: freshState.getMoveCount() },
        canUndo: false,
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  async handleHashChange() {
    if (typeof window === 'undefined') return;
    const decoded = decodeShareHash(window.location.hash);
    if (!decoded) return;
    const catalog = get().catalog;
    if (!catalog.some((c) => c.file === decoded.puzzleFile)) return;
    await get().enterReplay(
      decoded.puzzleFile,
      decoded.moves,
      'share',
      decoded.scrambleCount,
      decoded.moves.length,
    );
  },

  async saveToCloud(forceFork = false) {
    const s = get();
    if (s.mode !== 'free' || s.replayActive || !activeDef || !activeState) return;

    if (!forceFork && s.cloudSaveId && s.cloudCanEdit && s.cloudEditToken) {
      await get().syncCloudNow();
      return;
    }

    const payload = buildCloudPayload(s);
    if (!payload) return;

    cancelCloudAutoSync();
    const isFork = Boolean(forceFork && s.cloudSaveId);
    set({ cloudSyncStatus: 'saving', cloudError: null });

    try {
      const created = await createCloudSave({
        puzzleFile: s.activePuzzleFile,
        moveCount: activeState.getMoveCount(),
        isSolved: activeState.isSolved(),
        payload,
      });

      await saveCloudCredential(created.id, created.editToken, created.puzzleFile);
      cloudDirty = false;

      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', `/s/${encodeURIComponent(created.id)}`);
      }

      set({
        cloudSaveId: created.id,
        cloudCanEdit: true,
        cloudEditToken: created.editToken,
        cloudSyncStatus: 'saved',
        cloudLastSyncedAt: created.updatedAt,
        cloudError: null,
      });

      get().showUndoToast({
        messageKey: isFork ? 'toast.cloudForked' : 'toast.cloudSaved',
        messageParams: { id: created.id },
        canUndo: false,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({
        cloudSyncStatus: 'error',
        cloudError: message,
      });
      get().showUndoToast({
        messageKey: 'toast.cloudSaveError',
        messageParams: { message },
        canUndo: false,
      });
    }
  },

  async loadFromCloud(id, editTokenFromUrl) {
    stopFormulaPlayTimer();
    stopLearnDemoTimer();
    cancelCloudAutoSync();
    cloudDirty = false;

    set({
      loading: true,
      error: null,
      cloudSyncStatus: 'saving',
      cloudError: null,
      shareModalOpen: false,
      activeDrawer: 'none',
      macroDrawerOpen: false,
      pickerOpen: false,
      bookmarksOpen: false,
      finderOpen: false,
      coachOpen: false,
      coachHint: null,
      resultSummary: null,
      setupPhase: 'idle',
      setupMoves: [],
      macroRecording: false,
      macroRecordedMoves: [],
      replayActive: false,
      replayPuzzleFile: '',
      replayMoves: [],
      replayStep: 0,
      replayPlaying: false,
      replayScrambleCount: undefined,
    });
    syncSceneSidebarOffset('none', get().narrowScreen);

    try {
      const rec = await fetchCloudSave(id);
      const catalog = get().catalog;
      if (!catalog.some((c) => c.file === rec.puzzleFile)) {
        throw new Error(`Unsupported puzzle in cloud save: ${rec.puzzleFile}`);
      }

      const def = await loadCachedPuzzleDef(rec.puzzleFile);
      const rawPayload = rec.payload;
      let state: PuzzleState;
      let scrambleMode: ScrambleMode = 'none';
      let elapsedMs = 0;
      let hasActiveFullScramble = false;

      if (
        rawPayload?.state &&
        Array.isArray(rawPayload.state.stickers) &&
        rawPayload.state.stickers.length === def.nStickers
      ) {
        state = PuzzleState.deserialize(def, rawPayload.state);
        scrambleMode = rawPayload.scrambleMode ?? 'none';
        elapsedMs = typeof rawPayload.elapsedMs === 'number' ? rawPayload.elapsedMs : 0;
        hasActiveFullScramble =
          Boolean(rawPayload.hasActiveFullScramble) && !state.isSolved();
      } else {
        state = new PuzzleState(def);
      }

      let editToken: string | null = null;
      if (editTokenFromUrl) {
        editToken = editTokenFromUrl;
        await saveCloudCredential(rec.id, editToken, rec.puzzleFile);
      } else {
        const storedCred = await getCloudCredential(rec.id);
        if (storedCred?.editToken) {
          editToken = storedCred.editToken;
          if (!storedCred.puzzleFile) {
            await saveCloudCredential(rec.id, editToken, rec.puzzleFile);
          }
        }
      }

      const canEdit = Boolean(editToken);

      activeDef = def;
      activeState = state;
      freePlayBackup = null;
      sandboxDef = null;
      sandboxState = null;
      learnDef = null;
      learnState = null;
      replayDef = null;
      replayState = null;

      if (activeScene) {
        activeScene.setForcedTwistTarget(null);
        activeScene.setDiffOverlay(null);
        activeScene.setHighlightedStickers([]);
        activeScene.setFilterMask(null);
        activeScene.setPulsingCubies([]);
        activeScene.loadPuzzle(def, state);
      }

      const idx = Math.max(0, catalog.findIndex((c) => c.file === rec.puzzleFile));
      const paletteMode = get().paletteMode;
      const isSolved = state.isSolved();
      lastActivityTime = Date.now();
      const startTimerNow =
        hasActiveFullScramble &&
        !isSolved &&
        !(typeof document !== 'undefined' && document.hidden);

      set({
        mode: 'free',
        loading: false,
        puzzleIndex: idx,
        activePuzzleFile: rec.puzzleFile,
        scrambleMode,
        fullScrambleCount: def.fullScramble,
        elapsedMs,
        hasActiveFullScramble,
        timerRunning: startTimerNow,
        timerPausedReason: hasActiveFullScramble && !startTimerNow ? 'hidden' : 'none',
        activeSliceMask: 1,
        maxSlices: computeMaxSlices(def),
        availableColorCounts: getAvailableColorCounts(def),
        nFaces: def.nFaces,
        faceColorHexes: computeFaceColorHexes(def, paletteMode),
        filterColorCounts: [],
        filterUnsolvedOnly: false,
        finderColors: [],
        matchedCubies: [],
        moveCount: state.getMoveCount(),
        canUndo: state.canUndo(),
        canRedo: state.canRedo(),
        isSolved,
        checkpoints: [...state.getCheckpoints()],
        progressBreakdown: computeProgressBreakdown(def, state.stickers),
        cellStates: activeScene ? activeScene.getCellScreenStates() : [],
        cloudSaveId: rec.id,
        cloudCanEdit: canEdit,
        cloudEditToken: editToken,
        cloudSyncStatus: 'saved',
        cloudLastSyncedAt: rec.updatedAt,
        cloudError: null,
      });

      scheduleSavePrefs(get());
      get().showUndoToast({
        messageKey: canEdit ? 'toast.cloudLoadedOwner' : 'toast.cloudLoadedReadOnly',
        messageParams: { id: rec.id },
        canUndo: false,
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({
        loading: false,
        cloudSaveId: null,
        cloudCanEdit: false,
        cloudEditToken: null,
        cloudSyncStatus: 'error',
        cloudError: message,
      });
      get().showUndoToast({
        messageKey: 'toast.cloudLoadError',
        messageParams: { message },
        canUndo: false,
      });
      return false;
    }
  },

  setCloudAutoSync(enabled) {
    set({ cloudAutoSync: enabled });
    if (!enabled) {
      cancelCloudAutoSync();
    } else if (cloudDirty) {
      scheduleCloudAutoSync(get());
    }
  },

  async syncCloudNow() {
    const s = get();
    if (
      !s.cloudSaveId ||
      !s.cloudCanEdit ||
      !s.cloudEditToken ||
      s.mode !== 'free' ||
      s.replayActive ||
      !activeDef ||
      !activeState
    ) {
      return;
    }

    const payload = buildCloudPayload(s);
    if (!payload) return;

    cancelCloudAutoSync();
    set({ cloudSyncStatus: 'saving', cloudError: null });

    try {
      const updated = await updateCloudSave({
        id: s.cloudSaveId,
        editToken: s.cloudEditToken,
        puzzleFile: s.activePuzzleFile,
        moveCount: activeState.getMoveCount(),
        isSolved: activeState.isSolved(),
        payload,
      });
      cloudDirty = false;
      set({
        cloudSyncStatus: 'saved',
        cloudLastSyncedAt: updated.updatedAt,
        cloudError: null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const isForbidden = err instanceof CloudSaveApiError && err.status === 403;
      set({
        cloudSyncStatus: 'error',
        cloudError: message,
        ...(isForbidden ? { cloudCanEdit: false } : {}),
      });
    }
  },

  flushCloudBeacon() {
    const s = get();
    if (
      !cloudDirty ||
      !s.cloudAutoSync ||
      !s.cloudSaveId ||
      !s.cloudCanEdit ||
      !s.cloudEditToken ||
      s.mode !== 'free' ||
      s.replayActive ||
      !activeState
    ) {
      return false;
    }
    const payload = buildCloudPayload(s);
    if (!payload) return false;
    const sent = beaconSyncCloudSave({
      id: s.cloudSaveId,
      editToken: s.cloudEditToken,
      puzzleFile: s.activePuzzleFile,
      moveCount: activeState.getMoveCount(),
      isSolved: activeState.isSolved(),
      payload,
    });
    if (sent) {
      cloudDirty = false;
      cancelCloudAutoSync();
    }
    return sent;
  },
}));
