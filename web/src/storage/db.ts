/**
 * Persistent storage backed by IndexedDB (via `idb-keyval`) with graceful
 * localStorage / in-memory fallback for non-browser test environments.
 */
import { createStore, del, get, keys, set, type UseStore } from 'idb-keyval';
import type { MacroDef, SerializedPuzzleState } from '../engine';
import type { AppLanguage } from '../i18n';
import type { AnimSpeed, PaletteMode, ThemeMode } from '../renderer';

export type ScrambleMode = 'none' | 'light' | 'medium' | 'full';

export interface UserPreferences {
  theme: ThemeMode;
  language: AppLanguage;
  paletteMode: PaletteMode;
  showSymbols: boolean;
  animSpeed: AnimSpeed;
  faceShrink: number;
  stickerShrink: number;
  eyeW: number;
  lastPuzzleFile: string;
  onboardingCompleted: boolean;
  completedLessonIds: string[];
  completedDrillIds: string[];
}

export const DEFAULT_PREFERENCES: Omit<UserPreferences, 'language'> = {
  theme: 'dark',
  paletteMode: 'default',
  showSymbols: false,
  animSpeed: 'normal',
  faceShrink: 0.60,
  stickerShrink: 0.65,
  eyeW: 1.50,
  lastPuzzleFile: '4-3-3_3.mc4d',
  onboardingCompleted: false,
  completedLessonIds: [],
  completedDrillIds: [],
};

export interface SavedPuzzleRecord {
  puzzleFile: string;
  state: SerializedPuzzleState;
  scrambleMode: ScrambleMode;
  elapsedMs: number;
  hasActiveFullScramble: boolean;
  updatedAt: number;
}

export interface PuzzleBestRecord {
  puzzleFile: string;
  bestTimeMs: number | null;
  bestMoves: number | null;
  solvedCount: number;
  updatedAt: number;
}

const KEY_PREFS = 'hc4d:prefs';
const KEY_PUZZLE_PREFIX = 'hc4d:puzzle:';
const KEY_RECORD_PREFIX = 'hc4d:record:';
const KEY_CUSTOM_MACROS = 'hc4d:custom-macros';

const memoryStore = new Map<string, unknown>();
let idbStore: UseStore | null | undefined;

function hasIndexedDB(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function getIdbStore(): UseStore | null {
  if (idbStore !== undefined) return idbStore;
  if (!hasIndexedDB()) {
    idbStore = null;
    return null;
  }
  try {
    idbStore = createStore('hypercube4d-db', 'kv');
  } catch {
    idbStore = null;
  }
  return idbStore;
}

function hasLocalStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  const store = getIdbStore();
  if (store) {
    try {
      return await get<T>(key, store);
    } catch {
      // Fallback below
    }
  }
  if (hasLocalStorage()) {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch {
      // Fallback below
    }
  }
  return memoryStore.get(key) as T | undefined;
}

export async function kvSet<T>(key: string, value: T): Promise<void> {
  const store = getIdbStore();
  if (store) {
    try {
      await set(key, value, store);
      return;
    } catch {
      // Fallback below
    }
  }
  if (hasLocalStorage()) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return;
    } catch {
      // Fallback below
    }
  }
  memoryStore.set(key, structuredClone(value));
}

export async function kvDel(key: string): Promise<void> {
  const store = getIdbStore();
  if (store) {
    try {
      await del(key, store);
      return;
    } catch {
      // Fallback below
    }
  }
  if (hasLocalStorage()) {
    try {
      localStorage.removeItem(key);
      return;
    } catch {
      // Fallback below
    }
  }
  memoryStore.delete(key);
}

export async function kvKeys(): Promise<string[]> {
  const store = getIdbStore();
  if (store) {
    try {
      const all = await keys(store);
      return all.map((k) => String(k));
    } catch {
      // Fallback below
    }
  }
  if (hasLocalStorage()) {
    try {
      const out: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) out.push(k);
      }
      return out;
    } catch {
      // Fallback below
    }
  }
  return Array.from(memoryStore.keys());
}

export function clearFallbackStorage(): void {
  memoryStore.clear();
  if (hasLocalStorage()) {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith('hc4d:')) toRemove.push(k);
      }
      for (const k of toRemove) localStorage.removeItem(k);
    } catch {
      // ignore
    }
  }
}

export async function loadPreferences(): Promise<Partial<UserPreferences> | null> {
  const prefs = await kvGet<Partial<UserPreferences>>(KEY_PREFS);
  if (!prefs) return null;
  if (prefs.faceShrink === 0.9 && prefs.stickerShrink === 0.88 && prefs.eyeW === 2.0) {
    const migrated: Partial<UserPreferences> = {
      ...prefs,
      faceShrink: DEFAULT_PREFERENCES.faceShrink,
      stickerShrink: DEFAULT_PREFERENCES.stickerShrink,
      eyeW: DEFAULT_PREFERENCES.eyeW,
    };
    await kvSet(KEY_PREFS, migrated);
    return migrated;
  }
  return prefs;
}

export async function savePreferences(prefs: UserPreferences): Promise<void> {
  await kvSet(KEY_PREFS, prefs);
}

export async function loadPuzzleRecord(puzzleFile: string): Promise<SavedPuzzleRecord | null> {
  const rec = await kvGet<SavedPuzzleRecord>(`${KEY_PUZZLE_PREFIX}${puzzleFile}`);
  return rec ?? null;
}

export async function savePuzzleRecord(record: SavedPuzzleRecord): Promise<void> {
  await kvSet(`${KEY_PUZZLE_PREFIX}${record.puzzleFile}`, record);
}

export async function deletePuzzleRecord(puzzleFile: string): Promise<void> {
  await kvDel(`${KEY_PUZZLE_PREFIX}${puzzleFile}`);
}

export async function loadAllPuzzleRecords(): Promise<Record<string, SavedPuzzleRecord>> {
  const allKeys = await kvKeys();
  const out: Record<string, SavedPuzzleRecord> = {};
  for (const k of allKeys) {
    if (!k.startsWith(KEY_PUZZLE_PREFIX)) continue;
    const rec = await kvGet<SavedPuzzleRecord>(k);
    if (rec && rec.puzzleFile) {
      out[rec.puzzleFile] = rec;
    }
  }
  return out;
}

export async function loadBestRecord(puzzleFile: string): Promise<PuzzleBestRecord | null> {
  const rec = await kvGet<PuzzleBestRecord>(`${KEY_RECORD_PREFIX}${puzzleFile}`);
  return rec ?? null;
}

export async function saveBestRecord(record: PuzzleBestRecord): Promise<void> {
  await kvSet(`${KEY_RECORD_PREFIX}${record.puzzleFile}`, record);
}

export async function loadAllBestRecords(): Promise<Record<string, PuzzleBestRecord>> {
  const allKeys = await kvKeys();
  const out: Record<string, PuzzleBestRecord> = {};
  for (const k of allKeys) {
    if (!k.startsWith(KEY_RECORD_PREFIX)) continue;
    const rec = await kvGet<PuzzleBestRecord>(k);
    if (rec && rec.puzzleFile) {
      out[rec.puzzleFile] = rec;
    }
  }
  return out;
}

export async function loadCustomMacros(): Promise<MacroDef[]> {
  const list = await kvGet<MacroDef[]>(KEY_CUSTOM_MACROS);
  if (!Array.isArray(list)) return [];
  return list.filter(
    (m): m is MacroDef =>
      Boolean(m) &&
      typeof m.id === 'string' &&
      typeof m.name === 'string' &&
      typeof m.puzzleFile === 'string' &&
      Array.isArray(m.moves),
  );
}

export async function saveCustomMacros(macros: MacroDef[]): Promise<void> {
  await kvSet(KEY_CUSTOM_MACROS, macros);
}

export interface DebouncedSaver {
  schedule: (fn: () => Promise<void> | void) => void;
  flush: () => Promise<void>;
  cancel: () => void;
}

export function createDebouncedSaver(delayMs = 250): DebouncedSaver {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingFn: (() => Promise<void> | void) | null = null;

  return {
    schedule(fn) {
      pendingFn = fn;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        const run = pendingFn;
        pendingFn = null;
        if (run) void run();
      }, delayMs);
    },
    async flush() {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      const run = pendingFn;
      pendingFn = null;
      if (run) await run();
    },
    cancel() {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      pendingFn = null;
    },
  };
}
