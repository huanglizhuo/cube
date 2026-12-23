import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Box,
  Check,
  ChevronDown,
  Clock,
  FlaskConical,
  Languages,
  Lightbulb,
  Moon,
  Pause,
  Plus,
  Redo2,
  RotateCcw,
  Settings,
  Share2,
  Shuffle,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  Workflow,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MAX_CHECKPOINTS } from '../../engine';
import { formatTimeMs, useAppStore, type AppMode } from '../../store/useAppStore';
import { getPieceTypeLabel, getPuzzleDisplayName } from '../helpers';

export function TopHud() {
  const { t } = useTranslation(['common', 'puzzle']);

  const theme = useAppStore((s) => s.theme);
  const language = useAppStore((s) => s.language);
  const mode = useAppStore((s) => s.mode);
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const activePuzzleFile = useAppStore((s) => s.activePuzzleFile);
  const catalog = useAppStore((s) => s.catalog);
  const moveCount = useAppStore((s) => s.moveCount);
  const elapsedMs = useAppStore((s) => s.elapsedMs);
  const hasActiveFullScramble = useAppStore((s) => s.hasActiveFullScramble);
  const timerRunning = useAppStore((s) => s.timerRunning);
  const timerPausedReason = useAppStore((s) => s.timerPausedReason);
  const isSolved = useAppStore((s) => s.isSolved);
  const canUndo = useAppStore((s) => s.canUndo);
  const canRedo = useAppStore((s) => s.canRedo);
  const fullScrambleCount = useAppStore((s) => s.fullScrambleCount);
  const progressBreakdown = useAppStore((s) => s.progressBreakdown);
  const checkpoints = useAppStore((s) => s.checkpoints);
  const bookmarksOpen = useAppStore((s) => s.bookmarksOpen);
  const undoToast = useAppStore((s) => s.undoToast);
  const macroDrawerOpen = useAppStore((s) => s.macroDrawerOpen);
  const macroRecording = useAppStore((s) => s.macroRecording);
  const coachOpen = useAppStore((s) => s.coachOpen);
  const replayActive = useAppStore((s) => s.replayActive);

  const setPickerOpen = useAppStore((s) => s.setPickerOpen);
  const setMode = useAppStore((s) => s.setMode);
  const openSettings = useAppStore((s) => s.openSettings);
  const setMacroDrawerOpen = useAppStore((s) => s.setMacroDrawerOpen);
  const setCoachOpen = useAppStore((s) => s.setCoachOpen);
  const setShareModalOpen = useAppStore((s) => s.setShareModalOpen);
  const setTheme = useAppStore((s) => s.setTheme);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const scramble = useAppStore((s) => s.scramble);
  const resetPuzzle = useAppStore((s) => s.resetPuzzle);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const setBookmarksOpen = useAppStore((s) => s.setBookmarksOpen);
  const saveCheckpoint = useAppStore((s) => s.saveCheckpoint);
  const restoreCheckpoint = useAppStore((s) => s.restoreCheckpoint);
  const deleteCheckpoint = useAppStore((s) => s.deleteCheckpoint);

  const [scrambleOpen, setScrambleOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const scrambleRef = useRef<HTMLDivElement | null>(null);
  const bookmarksRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (scrambleOpen && scrambleRef.current && !scrambleRef.current.contains(target)) {
        setScrambleOpen(false);
      }
      if (bookmarksOpen && bookmarksRef.current && !bookmarksRef.current.contains(target)) {
        setBookmarksOpen(false);
      }
      if (progressOpen && progressRef.current && !progressRef.current.contains(target)) {
        setProgressOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [scrambleOpen, bookmarksOpen, progressOpen]);

  const isDark = theme === 'dark';
  const currentEntry = catalog.find((c) => c.file === activePuzzleFile);
  const puzzleName = getPuzzleDisplayName(t, activePuzzleFile, currentEntry?.name);

  const glassClass = isDark
    ? 'border-white/10 bg-slate-900/65 text-slate-100'
    : 'border-slate-900/12 bg-white/75 text-slate-900';

  const btnBase = isDark
    ? 'hover:bg-white/10 text-slate-200 disabled:text-slate-600'
    : 'hover:bg-slate-900/8 text-slate-700 disabled:text-slate-300';

  const dropdownClass = isDark
    ? 'border-white/12 bg-slate-900/95 text-slate-100 shadow-2xl'
    : 'border-slate-900/12 bg-white/95 text-slate-900 shadow-2xl';

  const modes: Array<{ id: AppMode; label: string; icon: typeof Box }> = [
    { id: 'free', label: t('common:nav.freeMode'), icon: Sparkles },
    { id: 'learn', label: t('common:nav.learnMode'), icon: BookOpen },
    { id: 'formulas', label: t('common:nav.formulasMode'), icon: FlaskConical },
  ];

  const undoEnabled = canUndo || Boolean(undoToast?.canUndo && undoToast.snapshot);
  const isPaused = hasActiveFullScramble && !timerRunning && !isSolved;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-2 p-3">
      {/* Left: Brand + Puzzle Picker + Mode Switcher */}
      <div className={`pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-2xl border p-1.5 shadow-xl backdrop-blur-xl ${glassClass}`}>
        <div className="flex items-center gap-1.5 pl-1.5 pr-1">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 text-white shadow-inner">
            <Box className="h-4 w-4" />
          </div>
          <span className="hidden text-sm font-bold tracking-tight sm:inline">
            {t('common:app.title')}
          </span>
        </div>

        <div className={`h-5 w-px ${isDark ? 'bg-white/10' : 'bg-slate-900/10'}`} />

        {/* Puzzle Picker Trigger */}
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          title={t('common:nav.switchPuzzle')}
          className={`flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
            isDark ? 'bg-white/8 hover:bg-white/14' : 'bg-slate-900/6 hover:bg-slate-900/12'
          }`}
        >
          <span className="max-w-[140px] truncate sm:max-w-[180px]">{puzzleName}</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-70" />
        </button>

        {/* Mode Switcher */}
        <div
          className={`hidden items-center gap-0.5 rounded-xl p-0.5 md:flex ${
            isDark ? 'bg-black/25' : 'bg-slate-900/6'
          }`}
        >
          {modes.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? isDark
                      ? 'bg-sky-500/25 text-sky-200 shadow-sm'
                      : 'bg-white text-sky-700 shadow-sm'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Center: Stage Progress Pill + Moves & Timer */}
      {progressBreakdown && (
        <div
          ref={progressRef}
          className="pointer-events-auto relative hidden items-center gap-2 lg:flex"
          onMouseEnter={() => setProgressOpen(true)}
          onMouseLeave={() => setProgressOpen(false)}
        >
          <button
            type="button"
            onClick={() => setProgressOpen((o) => !o)}
            className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-2 text-xs shadow-xl backdrop-blur-xl transition ${glassClass}`}
          >
            {/* Solved / Progress */}
            <div className="flex items-center gap-2">
              {isSolved ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
                  <Check className="h-3 w-3" />
                  {t('common:hud.solvedBadge')}
                </span>
              ) : (
                <>
                  <div className={`h-1.5 w-16 overflow-hidden rounded-full ${isDark ? 'bg-white/10' : 'bg-slate-900/12'}`}>
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                      style={{ width: `${Math.round(progressBreakdown.percent)}%` }}
                    />
                  </div>
                  <span className="tabular-nums font-medium opacity-85">
                    {t('common:hud.progress', {
                      solved: progressBreakdown.solvedCubies,
                      total: progressBreakdown.totalCubies,
                    })}
                  </span>
                </>
              )}
            </div>

            <div className={`h-3.5 w-px ${isDark ? 'bg-white/12' : 'bg-slate-900/12'}`} />

            {/* Move count */}
            <span className="tabular-nums font-semibold">
              {t('common:hud.moves', { count: moveCount })}
            </span>

            {/* Timer (shown during active full scramble or when elapsed > 0) */}
            {(hasActiveFullScramble || elapsedMs > 0) && (
              <>
                <div className={`h-3.5 w-px ${isDark ? 'bg-white/12' : 'bg-slate-900/12'}`} />
                <span
                  title={
                    isPaused
                      ? timerPausedReason === 'hidden'
                        ? t('common:hud.pausedHidden')
                        : t('common:hud.pausedIdle')
                      : undefined
                  }
                  className={`inline-flex items-center gap-1 tabular-nums font-semibold ${
                    isPaused ? 'text-amber-400' : timerRunning ? 'text-sky-400' : 'opacity-80'
                  }`}
                >
                  {isPaused ? <Pause className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                  {formatTimeMs(elapsedMs)}
                  {isPaused && (
                    <span className="ml-0.5 rounded bg-amber-500/20 px-1 py-0.2 text-[10px] font-medium">
                      {t('common:hud.paused')}
                    </span>
                  )}
                </span>
              </>
            )}
          </button>

          {/* Expandable Progress Breakdown */}
          {progressOpen && (
            <div className={`absolute left-1/2 top-full mt-2 w-64 -translate-x-1/2 rounded-2xl border p-3.5 backdrop-blur-xl ${dropdownClass}`}>
              <div className="mb-2.5 flex items-center justify-between text-xs font-semibold">
                <span>{t('common:hud.progressTitle')}</span>
                <span className="tabular-nums text-sky-400">{Math.round(progressBreakdown.percent)}%</span>
              </div>
              <div className="space-y-2">
                {progressBreakdown.byColorCount.map((item) => (
                  <div key={item.colorCount} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium opacity-85">
                        {getPieceTypeLabel(t, item.colorCount)}
                      </span>
                      <span className="tabular-nums opacity-70">
                        {item.solved}/{item.total}
                      </span>
                    </div>
                    <div className={`h-1.5 overflow-hidden rounded-full ${isDark ? 'bg-white/10' : 'bg-slate-900/10'}`}>
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          item.solved === item.total ? 'bg-emerald-400' : 'bg-sky-400'
                        }`}
                        style={{ width: `${Math.round(item.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Right: Scramble, Undo/Redo, Bookmarks, Lang, Theme, Settings */}
      <div className={`pointer-events-auto flex items-center gap-1 rounded-2xl border p-1.5 shadow-xl backdrop-blur-xl ${glassClass}`}>
        {/* Scramble Dropdown */}
        <div ref={scrambleRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setScrambleOpen((o) => !o);
              setBookmarksOpen(false);
            }}
            className={`flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
              isDark
                ? 'bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                : 'bg-sky-600/12 text-sky-700 hover:bg-sky-600/20'
            }`}
          >
            <Shuffle className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden whitespace-nowrap sm:inline">{t('common:scramble.menu')}</span>
            <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
          </button>

          {scrambleOpen && (
            <div className={`absolute right-0 top-full mt-2 w-60 rounded-2xl border p-1.5 backdrop-blur-xl ${dropdownClass}`}>
              <button
                type="button"
                onClick={() => {
                  scramble('light');
                  setScrambleOpen(false);
                }}
                className={`flex w-full cursor-pointer flex-col rounded-xl px-3 py-2 text-left transition ${isDark ? 'hover:bg-white/10' : 'hover:bg-slate-900/6'}`}
              >
                <span className="text-xs font-semibold">{t('common:scramble.light')}</span>
                <span className="text-[11px] opacity-65">{t('common:scramble.lightDesc')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  scramble('medium');
                  setScrambleOpen(false);
                }}
                className={`flex w-full cursor-pointer flex-col rounded-xl px-3 py-2 text-left transition ${isDark ? 'hover:bg-white/10' : 'hover:bg-slate-900/6'}`}
              >
                <span className="text-xs font-semibold">{t('common:scramble.medium')}</span>
                <span className="text-[11px] opacity-65">{t('common:scramble.mediumDesc')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  scramble('full');
                  setScrambleOpen(false);
                }}
                className={`flex w-full cursor-pointer flex-col rounded-xl px-3 py-2 text-left transition ${isDark ? 'hover:bg-white/10' : 'hover:bg-slate-900/6'}`}
              >
                <span className="text-xs font-semibold text-sky-400">{t('common:scramble.full')}</span>
                <span className="text-[11px] opacity-65">
                  {t('common:scramble.fullDesc', { count: fullScrambleCount })}
                </span>
              </button>
              <div className={`my-1 h-px ${isDark ? 'bg-white/10' : 'bg-slate-900/10'}`} />
              <button
                type="button"
                onClick={() => {
                  resetPuzzle();
                  setScrambleOpen(false);
                }}
                className={`flex w-full cursor-pointer items-start gap-2 rounded-xl px-3 py-2 text-left transition ${
                  isDark ? 'hover:bg-rose-500/15 text-rose-300' : 'hover:bg-rose-600/10 text-rose-600'
                }`}
              >
                <RotateCcw className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div className="flex flex-col">
                  <span className="text-xs font-semibold">{t('common:scramble.reset')}</span>
                  <span className="text-[11px] opacity-70">{t('common:scramble.resetDesc')}</span>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Undo / Redo */}
        <button
          type="button"
          onClick={undo}
          disabled={!undoEnabled}
          title={t('common:history.undo')}
          aria-label={t('common:history.undo')}
          className={`cursor-pointer rounded-xl p-1.5 transition disabled:cursor-not-allowed ${btnBase}`}
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          title={t('common:history.redo')}
          aria-label={t('common:history.redo')}
          className={`cursor-pointer rounded-xl p-1.5 transition disabled:cursor-not-allowed ${btnBase}`}
        >
          <Redo2 className="h-4 w-4" />
        </button>

        {/* Bookmarks Popover */}
        <div ref={bookmarksRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setBookmarksOpen(!bookmarksOpen);
              setScrambleOpen(false);
            }}
            title={t('common:bookmarks.title')}
            aria-label={t('common:bookmarks.title')}
            className={`relative cursor-pointer rounded-xl p-1.5 transition ${
              bookmarksOpen
                ? isDark
                  ? 'bg-amber-500/25 text-amber-200'
                  : 'bg-amber-500/20 text-amber-700'
                : btnBase
            }`}
          >
            <Bookmark className="h-4 w-4" />
            {checkpoints.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-500 text-[9px] font-bold text-slate-950">
                {checkpoints.length}
              </span>
            )}
          </button>

          {bookmarksOpen && (
            <div className={`absolute right-0 top-full mt-2 w-68 rounded-2xl border p-3 backdrop-blur-xl ${dropdownClass}`}>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                <span>{t('common:bookmarks.title')}</span>
                <span className="tabular-nums opacity-60">
                  {checkpoints.length}/{MAX_CHECKPOINTS}
                </span>
              </div>

              {checkpoints.length === 0 ? (
                <p className="py-3 text-center text-[11px] opacity-60">
                  {t('common:bookmarks.empty')}
                </p>
              ) : (
                <div className="mb-2 space-y-1.5">
                  {checkpoints.map((cp) => (
                    <div
                      key={cp.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 ${
                        isDark ? 'border-white/8 bg-white/5' : 'border-slate-900/8 bg-slate-900/4'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => restoreCheckpoint(cp.id)}
                        className="flex min-w-0 flex-1 cursor-pointer flex-col text-left"
                        title={t('common:bookmarks.restore')}
                      >
                        <span className="truncate text-xs font-semibold hover:text-sky-400">
                          {cp.label}
                        </span>
                        <span className="text-[10px] opacity-60">
                          {t('common:bookmarks.movesAt', { count: cp.moveCount })} ·{' '}
                          {new Date(cp.createdAt).toLocaleTimeString(language, {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCheckpoint(cp.id)}
                        title={t('common:bookmarks.delete')}
                        aria-label={t('common:bookmarks.delete')}
                        className={`cursor-pointer rounded-lg p-1 transition ${
                          isDark ? 'text-slate-400 hover:bg-rose-500/20 hover:text-rose-300' : 'text-slate-500 hover:bg-rose-500/15 hover:text-rose-600'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={checkpoints.length >= MAX_CHECKPOINTS}
                onClick={() =>
                  saveCheckpoint(
                    t('common:bookmarks.defaultName', { index: checkpoints.length + 1 }),
                  )
                }
                className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                  isDark
                    ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/35'
                    : 'bg-sky-600/15 text-sky-700 hover:bg-sky-600/25'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                {checkpoints.length >= MAX_CHECKPOINTS
                  ? t('common:bookmarks.limitReached', { max: MAX_CHECKPOINTS })
                  : t('common:bookmarks.save')}
              </button>
            </div>
          )}
        </div>

        {/* Free-mode P2 tools: Coach & Visual Macros */}
        {mode === 'free' && (
          <>
            <button
              type="button"
              onClick={() => setCoachOpen(!coachOpen)}
              title={t('common:nav.coach')}
              aria-label={t('common:nav.coach')}
              aria-pressed={coachOpen}
              className={`cursor-pointer rounded-xl p-1.5 transition ${
                coachOpen
                  ? isDark
                    ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/40'
                    : 'bg-amber-500/20 text-amber-700 ring-1 ring-amber-500/35'
                  : btnBase
              }`}
            >
              <Lightbulb className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMacroDrawerOpen(!macroDrawerOpen)}
              title={t('common:nav.macros')}
              aria-label={t('common:nav.macros')}
              aria-pressed={macroDrawerOpen}
              className={`relative cursor-pointer rounded-xl p-1.5 transition ${
                macroDrawerOpen || activeDrawer === 'macros'
                  ? isDark
                    ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/40'
                    : 'bg-sky-600/15 text-sky-700 ring-1 ring-sky-500/35'
                  : btnBase
              }`}
            >
              <Workflow className="h-4 w-4" />
              {macroRecording && (
                <span className="absolute right-0.5 top-0.5 h-2 w-2 animate-pulse rounded-full bg-rose-500" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              title={t('common:nav.share')}
              aria-label={t('common:nav.share')}
              className={`cursor-pointer rounded-xl p-1.5 transition ${
                replayActive
                  ? isDark
                    ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/40'
                    : 'bg-indigo-600/15 text-indigo-700 ring-1 ring-indigo-500/35'
                  : btnBase
              }`}
            >
              <Share2 className="h-4 w-4" />
            </button>
          </>
        )}

        <div className={`mx-0.5 h-4 w-px ${isDark ? 'bg-white/10' : 'bg-slate-900/10'}`} />

        {/* Language Toggle */}
        <button
          type="button"
          onClick={() => setLanguage(language === 'zh-CN' ? 'en-US' : 'zh-CN')}
          title={t('common:nav.languageToggle')}
          aria-label={t('common:nav.languageToggle')}
          className={`flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-bold transition ${btnBase}`}
        >
          <Languages className="h-3.5 w-3.5 shrink-0 opacity-80" />
          <span
            className={
              language === 'zh-CN'
                ? isDark
                  ? 'text-sky-400'
                  : 'text-sky-600'
                : 'opacity-45'
            }
          >
            中
          </span>
          <span className="opacity-35">/</span>
          <span
            className={
              language === 'en-US'
                ? isDark
                  ? 'text-sky-400'
                  : 'text-sky-600'
                : 'opacity-45'
            }
          >
            EN
          </span>
        </button>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={() => setTheme(isDark ? 'light' : 'dark')}
          title={isDark ? t('common:nav.themeToLight') : t('common:nav.themeToDark')}
          aria-label={isDark ? t('common:nav.themeToLight') : t('common:nav.themeToDark')}
          className={`cursor-pointer rounded-xl p-1.5 transition ${btnBase}`}
        >
          {isDark ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-indigo-600" />}
        </button>

        {/* Settings Drawer Button */}
        <button
          type="button"
          onClick={openSettings}
          title={t('common:nav.settings')}
          aria-label={t('common:nav.settings')}
          className={`cursor-pointer rounded-xl p-1.5 transition ${
            activeDrawer === 'settings'
              ? isDark
                ? 'bg-sky-500/25 text-sky-200'
                : 'bg-sky-600/15 text-sky-700'
              : btnBase
          }`}
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
