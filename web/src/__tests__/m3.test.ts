import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseMc4d, PuzzleDef, PuzzleState } from '../engine';
import {
  buildPuzzleCatalog,
  groupCatalogByFamily,
  type PuzzleIndexEntry,
} from '../data/puzzleCatalog';
import {
  DEFAULT_LANGUAGE,
  detectBrowserLanguage,
  DOCUMENT_TITLES,
  I18N_NAMESPACES,
  resolveInitialLanguage,
  resources,
} from '../i18n';
import {
  clearFallbackStorage,
  DEFAULT_PREFERENCES,
  loadAllBestRecords,
  loadAllPuzzleRecords,
  loadBestRecord,
  loadPreferences,
  loadPuzzleRecord,
  saveBestRecord,
  savePreferences,
  savePuzzleRecord,
} from '../storage/db';
import {
  buildFilterMask,
  computeMaxSlices,
  formatTimeMs,
  isPuzzleRecordInProgress,
} from '../store/useAppStore';

const PUZZLES_DIR = resolve(process.cwd(), 'public/puzzles');

function loadLocalPuzzleDef(file: string): PuzzleDef {
  const buf = readFileSync(resolve(PUZZLES_DIR, file));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return new PuzzleDef(parseMc4d(ab));
}

function collectLeafKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

function getLeafValue(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, seg) => {
    if (acc && typeof acc === 'object') {
      return (acc as Record<string, unknown>)[seg];
    }
    return undefined;
  }, obj);
}

describe('i18n key parity and language resolution', () => {
  for (const ns of I18N_NAMESPACES) {
    it(`has identical keys and non-empty strings for zh-CN and en-US in "${ns}"`, () => {
      const zhKeys = collectLeafKeys(resources['zh-CN'][ns] as Record<string, unknown>);
      const enKeys = collectLeafKeys(resources['en-US'][ns] as Record<string, unknown>);

      expect(zhKeys).toEqual(enKeys);
      expect(zhKeys.length).toBeGreaterThan(0);

      for (const k of zhKeys) {
        const zhVal = getLeafValue(resources['zh-CN'][ns] as Record<string, unknown>, k);
        const enVal = getLeafValue(resources['en-US'][ns] as Record<string, unknown>, k);
        expect(typeof zhVal).toBe('string');
        expect(typeof enVal).toBe('string');
        expect((zhVal as string).trim().length).toBeGreaterThan(0);
        expect((enVal as string).trim().length).toBeGreaterThan(0);
      }
    });
  }

  it('has localized names for all 18 built-in puzzles in index.json', () => {
    const raw = readFileSync(resolve(PUZZLES_DIR, 'index.json'), 'utf8');
    const entries = JSON.parse(raw) as PuzzleIndexEntry[];
    expect(entries.length).toBe(18);

    const zhNames = resources['zh-CN'].puzzle.names as Record<string, string>;
    const enNames = resources['en-US'].puzzle.names as Record<string, string>;

    for (const entry of entries) {
      const id = entry.file.replace(/\.mc4d$/, '');
      expect(zhNames[id]).toBeTruthy();
      expect(enNames[id]).toBeTruthy();
    }
  });

  it('defaults to zh-CN when no saved preference exists and honors explicit choices', () => {
    expect(DEFAULT_LANGUAGE).toBe('zh-CN');
    expect(DOCUMENT_TITLES['zh-CN']).toBe('HyperCube4D · 4D 魔方');
    expect(DOCUMENT_TITLES['en-US']).toBe("HyperCube4D · 4D Rubik's Cube");

    expect(detectBrowserLanguage('zh-CN')).toBe('zh-CN');
    expect(detectBrowserLanguage('zh-TW')).toBe('zh-CN');
    expect(detectBrowserLanguage('zh')).toBe('zh-CN');
    expect(detectBrowserLanguage('ja-JP')).toBe('zh-CN');
    expect(detectBrowserLanguage('')).toBe('zh-CN');
    expect(detectBrowserLanguage('en-US')).toBe('en-US');

    expect(resolveInitialLanguage('en-US', 'zh-CN')).toBe('en-US');
    expect(resolveInitialLanguage('zh-CN', 'en-US')).toBe('zh-CN');
    expect(resolveInitialLanguage(null, 'zh-SG')).toBe('zh-CN');
    expect(resolveInitialLanguage(null, 'en-US')).toBe('zh-CN');
    expect(resolveInitialLanguage(undefined, 'fr-FR')).toBe('zh-CN');
    expect(resolveInitialLanguage(undefined, 'en-GB')).toBe('zh-CN');
  });
});

describe('puzzle catalog grouping and badges', () => {
  it('groups all 18 puzzles into the 4 expected families with beginner badges', () => {
    const raw = readFileSync(resolve(PUZZLES_DIR, 'index.json'), 'utf8');
    const entries = JSON.parse(raw) as PuzzleIndexEntry[];
    const catalog = buildPuzzleCatalog(entries);
    const groups = groupCatalogByFamily(catalog);

    expect(groups.map((g) => g.family)).toEqual([
      'hypercube',
      'simplex',
      'duoprism',
      'prism_120',
    ]);
    expect(groups.reduce((sum, g) => sum + g.items.length, 0)).toBe(18);

    const starter = catalog.find((c) => c.file === '4-3-3_2.mc4d');
    const classic = catalog.find((c) => c.file === '4-3-3_3.mc4d');
    expect(starter?.badgeKey).toBe('starter2x4');
    expect(classic?.badgeKey).toBe('classic3x4');
  });
});

describe('persistence round-trip (fallback storage)', () => {
  beforeEach(() => {
    clearFallbackStorage();
  });

  it('persists and restores user preferences', async () => {
    const prefs = {
      ...DEFAULT_PREFERENCES,
      theme: 'light' as const,
      language: 'zh-CN' as const,
      paletteMode: 'colorblind' as const,
      showSymbols: true,
      animSpeed: 'slow' as const,
      faceShrink: 0.84,
      stickerShrink: 0.8,
      eyeW: 1.65,
      lastPuzzleFile: '4-3-3_2.mc4d',
    };

    await savePreferences(prefs);
    const loaded = await loadPreferences();
    expect(loaded).toEqual(prefs);
  });

  it('migrates untouched legacy spacing defaults to the clearer defaults while preserving custom values', async () => {
    expect(DEFAULT_PREFERENCES.faceShrink).toBe(0.60);
    expect(DEFAULT_PREFERENCES.stickerShrink).toBe(0.65);
    expect(DEFAULT_PREFERENCES.eyeW).toBe(1.50);

    await savePreferences({
      ...DEFAULT_PREFERENCES,
      language: 'zh-CN',
      faceShrink: 0.9,
      stickerShrink: 0.88,
      eyeW: 2.0,
    });
    const migrated = await loadPreferences();
    expect(migrated?.faceShrink).toBe(0.60);
    expect(migrated?.stickerShrink).toBe(0.65);
    expect(migrated?.eyeW).toBe(1.50);

    await savePreferences({
      ...DEFAULT_PREFERENCES,
      language: 'en-US',
      faceShrink: 0.9,
      stickerShrink: 0.85,
      eyeW: 2.0,
    });
    const custom = await loadPreferences();
    expect(custom?.faceShrink).toBe(0.9);
    expect(custom?.stickerShrink).toBe(0.85);
    expect(custom?.eyeW).toBe(2.0);
  });

  it('serializes and restores PuzzleState including moves and checkpoints', async () => {
    const def = loadLocalPuzzleDef('4-3-3_2.mc4d');
    const state = new PuzzleState(def);
    const grips = def.getTwistableGrips();

    expect(state.move(grips[0], 1, 1)).toBe(true);
    expect(state.move(grips[1], -1, 1)).toBe(true);
    const cp = state.saveCheckpoint('After 2 moves');
    expect(cp).not.toBeNull();
    expect(state.move(grips[2], 1, 1)).toBe(true);

    const record = {
      puzzleFile: '4-3-3_2.mc4d',
      state: state.serialize(),
      scrambleMode: 'full' as const,
      elapsedMs: 42_500,
      hasActiveFullScramble: true,
      updatedAt: Date.now(),
    };

    await savePuzzleRecord(record);
    const loaded = await loadPuzzleRecord('4-3-3_2.mc4d');
    expect(loaded).not.toBeNull();
    expect(loaded!.elapsedMs).toBe(42_500);
    expect(loaded!.hasActiveFullScramble).toBe(true);
    expect(isPuzzleRecordInProgress(loaded)).toBe(true);

    const restored = PuzzleState.deserialize(def, loaded!.state);
    expect(Array.from(restored.stickers)).toEqual(Array.from(state.stickers));
    expect(restored.getMoveCount()).toBe(3);
    expect(restored.canUndo()).toBe(true);
    expect(restored.getCheckpoints().length).toBe(1);
    expect(restored.getCheckpoints()[0].label).toBe('After 2 moves');

    const allRecords = await loadAllPuzzleRecords();
    expect(Object.keys(allRecords)).toEqual(['4-3-3_2.mc4d']);
  });

  it('persists and retrieves per-puzzle best records', async () => {
    const rec = {
      puzzleFile: '4-3-3_3.mc4d',
      bestTimeMs: 125_000,
      bestMoves: 48,
      solvedCount: 2,
      updatedAt: Date.now(),
    };
    await saveBestRecord(rec);
    expect(await loadBestRecord('4-3-3_3.mc4d')).toEqual(rec);
    expect(Object.keys(await loadAllBestRecords())).toEqual(['4-3-3_3.mc4d']);
  });
});

describe('filter mask, slice calculation, and time formatting', () => {
  it('computes max slices accurately for 2^4, 3^4, and 5^4', () => {
    expect(computeMaxSlices(loadLocalPuzzleDef('4-3-3_2.mc4d'))).toBe(2);
    expect(computeMaxSlices(loadLocalPuzzleDef('4-3-3_3.mc4d'))).toBe(3);
    expect(computeMaxSlices(loadLocalPuzzleDef('4-3-3_5.mc4d'))).toBe(5);
  });

  it('builds exact sticker masks for color-count and unsolved-only filters', () => {
    const def = loadLocalPuzzleDef('4-3-3_3.mc4d');
    const state = new PuzzleState(def);

    // No filter -> null mask
    expect(buildFilterMask(def, state.stickers, [], false)).toBeNull();

    // Solved 3^4 with unsolved-only -> 0 visible stickers
    const unsolvedSolved = buildFilterMask(def, state.stickers, [], true)!;
    expect(unsolvedSolved.reduce((a, b) => a + b, 0)).toBe(0);

    // 2-color edges only on 3^4: 24 cubies * 2 stickers = 48 visible stickers
    const edgesOnly = buildFilterMask(def, state.stickers, [2], false)!;
    expect(edgesOnly.reduce((a, b) => a + b, 0)).toBe(48);

    // 3-color corners only on 3^4: 32 cubies * 3 stickers = 96 visible stickers
    const cornersOnly = buildFilterMask(def, state.stickers, [3], false)!;
    expect(cornersOnly.reduce((a, b) => a + b, 0)).toBe(96);

    // 4-color peaks only on 3^4: 16 cubies * 4 stickers = 64 visible stickers
    const peaksOnly = buildFilterMask(def, state.stickers, [4], false)!;
    expect(peaksOnly.reduce((a, b) => a + b, 0)).toBe(64);

    // Apply 1 outer twist -> some pieces become unsolved, centers stay solved
    const grip = def.getTwistableGrips()[0];
    state.move(grip, 1, 1);
    const unsolvedEdges = buildFilterMask(def, state.stickers, [2], true)!;
    const countUnsolvedEdges = unsolvedEdges.reduce((a, b) => a + b, 0);
    expect(countUnsolvedEdges).toBeGreaterThan(0);
    expect(countUnsolvedEdges).toBeLessThan(48);
  });

  it('formats elapsed milliseconds cleanly', () => {
    expect(formatTimeMs(0)).toBe('00:00');
    expect(formatTimeMs(9_400)).toBe('00:09');
    expect(formatTimeMs(65_000)).toBe('01:05');
    expect(formatTimeMs(3_661_000)).toBe('1:01:01');
  });
});
