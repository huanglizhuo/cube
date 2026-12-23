import { useEffect, useRef } from 'react';
import { CheckCircle2, Crosshair, Layers, Radar, UndoDot, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  DRAWER_OFFSET_PX,
  LEARN_DRAWER_OFFSET_PX,
  useAppStore,
} from '../../store/useAppStore';
import { getColorLabel } from '../helpers';
import { SetupHelperBar } from './SetupHelperBar';

export function ActionDock() {
  const { t } = useTranslation(['common', 'puzzle']);

  const mode = useAppStore((s) => s.mode);
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const narrowScreen = useAppStore((s) => s.narrowScreen);
  const theme = useAppStore((s) => s.theme);
  const maxSlices = useAppStore((s) => s.maxSlices);
  const activeSliceMask = useAppStore((s) => s.activeSliceMask);
  const availableColorCounts = useAppStore((s) => s.availableColorCounts);
  const filterColorCounts = useAppStore((s) => s.filterColorCounts);
  const filterUnsolvedOnly = useAppStore((s) => s.filterUnsolvedOnly);
  const finderOpen = useAppStore((s) => s.finderOpen);
  const finderColors = useAppStore((s) => s.finderColors);
  const finderExact = useAppStore((s) => s.finderExact);
  const matchedCubies = useAppStore((s) => s.matchedCubies);
  const faceColorHexes = useAppStore((s) => s.faceColorHexes);
  const nFaces = useAppStore((s) => s.nFaces);
  const showSymbols = useAppStore((s) => s.showSymbols);
  const setupPhase = useAppStore((s) => s.setupPhase);
  const replayActive = useAppStore((s) => s.replayActive);

  const setActiveSliceIndex = useAppStore((s) => s.setActiveSliceIndex);
  const toggleFilterColorCount = useAppStore((s) => s.toggleFilterColorCount);
  const clearFilterColorCounts = useAppStore((s) => s.clearFilterColorCounts);
  const toggleFilterUnsolvedOnly = useAppStore((s) => s.toggleFilterUnsolvedOnly);
  const setFinderOpen = useAppStore((s) => s.setFinderOpen);
  const toggleFinderColor = useAppStore((s) => s.toggleFinderColor);
  const clearFinderColors = useAppStore((s) => s.clearFinderColors);
  const setFinderExact = useAppStore((s) => s.setFinderExact);
  const focusOnPiece = useAppStore((s) => s.focusOnPiece);
  const startSetupRecording = useAppStore((s) => s.startSetupRecording);

  const finderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (finderOpen && finderRef.current && !finderRef.current.contains(e.target as Node)) {
        // Keep finder open if clicking canvas so user can inspect pulsed piece while rotating!
        const target = e.target as HTMLElement | null;
        if (target?.tagName === 'CANVAS') return;
        setFinderOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [finderOpen, setFinderOpen]);

  // Hide ActionDock in Formula Sandbox mode (which owns Diff Focus & timeline), during Replay Mode,
  // or on mobile (< 768px) when any Bottom Sheet drawer is open.
  if (mode === 'formulas' || replayActive || (narrowScreen && activeDrawer !== 'none')) return null;

  const isDark = theme === 'dark';
  const glassClass = isDark
    ? 'border-white/10 bg-slate-900/70 text-slate-100'
    : 'border-slate-900/12 bg-white/78 text-slate-900';

  const allActive = filterColorCounts.length === 0;
  const maxFinderSwatches = Math.min(nFaces, 16);

  const drawerOffset =
    !narrowScreen && (activeDrawer === 'settings' || activeDrawer === 'macros')
      ? DRAWER_OFFSET_PX
      : !narrowScreen && activeDrawer === 'learn'
        ? LEARN_DRAWER_OFFSET_PX
        : 0;

  return (
    <div
      ref={finderRef}
      style={drawerOffset > 0 ? { left: `calc(50% - ${drawerOffset / 2}px)` } : undefined}
      className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-20 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-col items-center gap-2 transition-[left] duration-300 ease-out md:bottom-4 md:max-w-[calc(100vw-2rem)]"
    >
      {/* Piece Finder Popover */}
      {finderOpen && (
        <div
          className={`w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl border p-3.5 shadow-2xl backdrop-blur-xl sm:w-[356px] ${
            isDark
              ? 'border-white/14 bg-slate-900/92 text-slate-100'
              : 'border-slate-900/12 bg-white/94 text-slate-900'
          }`}
        >
          <div className="mb-2 flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Radar className="h-3.5 w-3.5 text-sky-400" />
                <span>{t('common:dock.finderTitle')}</span>
              </div>
              <p className="mt-0.5 text-[11px] opacity-65">{t('common:dock.finderSubtitle')}</p>
            </div>
            <button
              type="button"
              onClick={() => setFinderOpen(false)}
              aria-label={t('common:nav.close')}
              className={`cursor-pointer rounded-lg p-1 transition ${
                isDark ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-slate-900/8'
              }`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Color Chips */}
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {faceColorHexes.slice(0, maxFinderSwatches).map((hex, colorIdx) => {
              const selected = finderColors.includes(colorIdx);
              const label = getColorLabel(t, nFaces, colorIdx);
              return (
                <button
                  key={colorIdx}
                  type="button"
                  onClick={() => toggleFinderColor(colorIdx)}
                  title={label}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium transition ${
                    selected
                      ? isDark
                        ? 'border-sky-400 bg-sky-500/25 text-white ring-1 ring-sky-400/50'
                        : 'border-sky-600 bg-sky-600/15 text-sky-950 ring-1 ring-sky-500/40'
                      : isDark
                        ? 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/12'
                        : 'border-slate-900/10 bg-slate-900/4 text-slate-700 hover:bg-slate-900/8'
                  }`}
                >
                  <span
                    className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-black/15"
                    style={{ backgroundColor: hex }}
                  >
                    {showSymbols && (
                      <span className="text-[8px] font-black text-slate-950/80">{colorIdx + 1}</span>
                    )}
                  </span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Controls row */}
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <label className="flex cursor-pointer items-center gap-1.5 opacity-80">
              <input
                type="checkbox"
                checked={finderExact}
                onChange={(e) => setFinderExact(e.target.checked)}
                className="accent-sky-500"
              />
              <span>{t('common:dock.finderExact')}</span>
            </label>
            {finderColors.length > 0 && (
              <button
                type="button"
                onClick={clearFinderColors}
                className="cursor-pointer font-medium text-sky-400 hover:underline"
              >
                {t('common:dock.finderClear')}
              </button>
            )}
          </div>

          {/* Match List */}
          <div className={`max-h-36 overflow-y-auto rounded-xl border p-2 ${isDark ? 'border-white/8 bg-black/20' : 'border-slate-900/8 bg-slate-900/4'}`}>
            {finderColors.length === 0 ? (
              <p className="py-2 text-center text-[11px] opacity-60">
                {t('common:dock.finderEmpty')}
              </p>
            ) : matchedCubies.length === 0 ? (
              <p className="py-2 text-center text-[11px] opacity-60">
                {t('common:dock.finderNoMatch')}
              </p>
            ) : (
              <div className="space-y-1.5">
                <div className="px-1 text-[10px] font-semibold uppercase tracking-wide opacity-60">
                  {t('common:dock.finderMatches', { count: matchedCubies.length })}
                </div>
                {matchedCubies.slice(0, 12).map((cubie) => {
                  const primaryCell = getColorLabel(t, nFaces, cubie.currentFaces[0] ?? 0);
                  return (
                    <div
                      key={cubie.cubieIndex}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[11px] ${
                        isDark ? 'bg-white/6' : 'bg-white/85'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex -space-x-1">
                          {cubie.currentColors.map((col, idx) => (
                            <span
                              key={`${col}-${idx}`}
                              className="h-3.5 w-3.5 rounded-full border border-black/20"
                              style={{ backgroundColor: faceColorHexes[col] ?? '#ccc' }}
                            />
                          ))}
                        </div>
                        <div className="truncate">
                          {cubie.isSolved ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" />
                              {t('common:dock.finderSolved')}
                            </span>
                          ) : (
                            <span className="opacity-80">
                              {t('common:dock.finderInCell', { cell: primaryCell })}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => focusOnPiece(cubie.cubieIndex)}
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                          isDark
                            ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/40'
                            : 'bg-sky-600/15 text-sky-700 hover:bg-sky-600/25'
                        }`}
                      >
                        <Crosshair className="h-3 w-3" />
                        {t('common:dock.finderFocus')}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Conjugate Setup Helper Bar (S · A · S⁻¹) */}
      <SetupHelperBar />

      {/* Main Bottom Dock Pill */}
      <div className={`no-scrollbar flex max-w-[calc(100vw-1rem)] flex-nowrap items-center gap-1.5 overflow-x-auto rounded-2xl border p-1.5 shadow-xl backdrop-blur-xl md:max-w-[calc(100vw-2rem)] md:flex-wrap md:justify-center md:overflow-visible ${glassClass}`}>
        {/* Layer selector (only when maxSlices > 1) */}
        {maxSlices > 1 && (
          <>
            <div className="flex shrink-0 items-center gap-0.5 px-1">
              <Layers className="mr-1 h-3.5 w-3.5 opacity-60" />
              {Array.from({ length: maxSlices }, (_, i) => {
                const bit = 1 << i;
                const active = (activeSliceMask & bit) !== 0;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActiveSliceIndex(i)}
                    title={t('common:dock.layerTooltip', { index: i + 1 })}
                    className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold tabular-nums transition ${
                      active
                        ? isDark
                          ? 'bg-indigo-500/35 text-indigo-100 ring-1 ring-indigo-400/40'
                          : 'bg-indigo-600 text-white shadow-sm'
                        : isDark
                          ? 'text-slate-300 hover:bg-white/10'
                          : 'text-slate-600 hover:bg-slate-900/8'
                    }`}
                  >
                    {t('common:dock.layerLabel', { index: i + 1 })}
                  </button>
                );
              })}
            </div>
            <div className={`h-5 w-px ${isDark ? 'bg-white/12' : 'bg-slate-900/12'}`} />
          </>
        )}

        {/* Piece Filter pills */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={clearFilterColorCounts}
            className={`cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-semibold transition ${
              allActive
                ? isDark
                  ? 'bg-white/18 text-white'
                  : 'bg-slate-900 text-white shadow-sm'
                : isDark
                  ? 'text-slate-300 hover:bg-white/10'
                  : 'text-slate-600 hover:bg-slate-900/8'
            }`}
          >
            {t('common:dock.filterAll')}
          </button>

          {availableColorCounts
            .filter((c) => c >= 2)
            .map((count) => {
              const active = filterColorCounts.includes(count);
              return (
                <button
                  key={count}
                  type="button"
                  onClick={() => toggleFilterColorCount(count)}
                  title={t('common:dock.filterPieceTooltip', { count })}
                  className={`cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? isDark
                        ? 'bg-sky-500/30 text-sky-100 ring-1 ring-sky-400/50'
                        : 'bg-sky-600 text-white shadow-sm'
                      : isDark
                        ? 'text-slate-300 hover:bg-white/10'
                        : 'text-slate-600 hover:bg-slate-900/8'
                  }`}
                >
                  {t('common:dock.filterPiece', { count })}
                </button>
              );
            })}

          <button
            type="button"
            onClick={toggleFilterUnsolvedOnly}
            className={`cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-semibold transition ${
              filterUnsolvedOnly
                ? isDark
                  ? 'bg-amber-500/30 text-amber-100 ring-1 ring-amber-400/50'
                  : 'bg-amber-500 text-slate-950 shadow-sm'
                : isDark
                  ? 'text-slate-300 hover:bg-white/10'
                  : 'text-slate-600 hover:bg-slate-900/8'
            }`}
          >
            {t('common:dock.filterUnsolved')}
          </button>
        </div>

        <div className={`h-5 w-px ${isDark ? 'bg-white/12' : 'bg-slate-900/12'}`} />

        {/* Piece Finder Trigger */}
        <button
          type="button"
          onClick={() => setFinderOpen(!finderOpen)}
          className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1 text-[11px] font-semibold transition ${
            finderOpen || finderColors.length > 0
              ? isDark
                ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40'
                : 'bg-emerald-600/15 text-emerald-800 ring-1 ring-emerald-500/35'
              : isDark
                ? 'text-slate-200 hover:bg-white/10'
                : 'text-slate-700 hover:bg-slate-900/8'
          }`}
        >
          <Radar className="h-3.5 w-3.5" />
          <span>{t('common:dock.finder')}</span>
          {finderColors.length > 0 && (
            <span className="rounded-full bg-emerald-500 px-1.5 text-[9px] font-bold text-slate-950">
              {matchedCubies.length}
            </span>
          )}
        </button>

        {/* Conjugate Setup Helper trigger (Free mode only) */}
        {mode === 'free' && (
          <>
            <div className={`h-5 w-px ${isDark ? 'bg-white/12' : 'bg-slate-900/12'}`} />
            <button
              type="button"
              onClick={startSetupRecording}
              disabled={setupPhase !== 'idle'}
              title={t('common:dock.setupTriggerTooltip')}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-1 text-[11px] font-semibold transition disabled:cursor-default ${
                setupPhase !== 'idle'
                  ? isDark
                    ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40'
                    : 'bg-amber-500/20 text-amber-800 ring-1 ring-amber-500/35'
                  : isDark
                    ? 'text-slate-300 hover:bg-white/10 hover:text-slate-100'
                    : 'text-slate-600 hover:bg-slate-900/8 hover:text-slate-900'
              }`}
            >
              <UndoDot className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('common:dock.setupTrigger')}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
