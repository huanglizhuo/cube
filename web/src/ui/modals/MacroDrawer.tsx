import { useMemo, useState } from 'react';
import {
  Circle,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Workflow,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../../store/useAppStore';
import { FORMULAS } from '../../tutorial/formulas';
import { SheetHandle } from '../common/SheetHandle';

export function MacroDrawer() {
  const { t } = useTranslation(['common', 'formulas']);

  const mode = useAppStore((s) => s.mode);
  const theme = useAppStore((s) => s.theme);
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const mobileSheetExpanded = useAppStore((s) => s.mobileSheetExpanded);
  const macroDrawerOpen = useAppStore((s) => s.macroDrawerOpen);
  const activePuzzleFile = useAppStore((s) => s.activePuzzleFile);
  const customMacros = useAppStore((s) => s.customMacros);
  const macroRecording = useAppStore((s) => s.macroRecording);
  const macroRecordedMoves = useAppStore((s) => s.macroRecordedMoves);

  const setMacroDrawerOpen = useAppStore((s) => s.setMacroDrawerOpen);
  const startMacroRecording = useAppStore((s) => s.startMacroRecording);
  const stopAndSaveMacro = useAppStore((s) => s.stopAndSaveMacro);
  const cancelMacroRecording = useAppStore((s) => s.cancelMacroRecording);
  const deleteCustomMacro = useAppStore((s) => s.deleteCustomMacro);
  const applyMacro = useAppStore((s) => s.applyMacro);
  const previewMacroAnchor = useAppStore((s) => s.previewMacroAnchor);

  const [macroName, setMacroName] = useState('');
  const [simplify, setSimplify] = useState(true);

  const filteredCustomMacros = useMemo(
    () => customMacros.filter((m) => m.puzzleFile === activePuzzleFile),
    [customMacros, activePuzzleFile],
  );

  const builtInMacros = useMemo(
    () => FORMULAS.filter((f) => f.targetPuzzle === activePuzzleFile),
    [activePuzzleFile],
  );

  if (mode !== 'free' || !macroDrawerOpen || activeDrawer !== 'macros') return null;

  const isDark = theme === 'dark';

  const sectionCard = isDark
    ? 'border-white/8 bg-white/[0.04]'
    : 'border-slate-900/8 bg-slate-900/[0.03]';

  const itemCard = isDark
    ? 'border-white/8 bg-white/[0.04] hover:border-sky-400/40 hover:bg-sky-500/[0.07]'
    : 'border-slate-900/8 bg-white/75 hover:border-sky-600/35 hover:bg-sky-50/70';

  const handleSave = () => {
    const saved = stopAndSaveMacro(macroName, simplify);
    if (saved) {
      setMacroName('');
    }
  };

  return (
    <aside
      aria-label={t('common:macros.title')}
      className={`fixed inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden rounded-t-3xl border border-b-0 pb-[env(safe-area-inset-bottom)] shadow-2xl backdrop-blur-2xl transition-[height] duration-300 ease-out animate-sheet-in md:inset-x-auto md:bottom-3 md:right-3 md:top-[68px] md:h-auto md:w-[min(360px,calc(100vw-1.5rem))] md:rounded-3xl md:border-b md:pb-0 md:animate-drawer-in ${
        mobileSheetExpanded ? 'h-[84dvh]' : 'h-[46dvh]'
      } ${
        isDark
          ? 'border-white/12 bg-slate-900/88 text-slate-100'
          : 'border-slate-900/12 bg-white/92 text-slate-900'
      }`}
    >
      <SheetHandle />
      {/* Header */}
      <div
        className={`flex shrink-0 items-center justify-between border-b px-5 py-2.5 md:py-3.5 ${
          isDark ? 'border-white/10' : 'border-slate-900/10'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Workflow className="h-4 w-4 shrink-0 text-sky-400" />
            <h2 className="truncate text-sm font-bold">{t('common:macros.title')}</h2>
          </div>
          <p className="mt-0.5 truncate text-[11px] opacity-60">
            {t('common:macros.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMacroDrawerOpen(false)}
          aria-label={t('common:nav.close')}
          className={`cursor-pointer rounded-xl p-1 transition ${
            isDark
              ? 'text-slate-400 hover:bg-white/10 hover:text-white'
              : 'text-slate-500 hover:bg-slate-900/8'
          }`}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
        {/* Record Custom Macro */}
        <section className={`space-y-2.5 rounded-2xl border p-3.5 ${sectionCard}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">{t('common:macros.recordSection')}</span>
            {macroRecording && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-400">
                <Circle className="h-2 w-2 animate-pulse fill-current" />
                {t('common:macros.movesCount', { count: macroRecordedMoves.length })}
              </span>
            )}
          </div>

          {!macroRecording ? (
            <button
              type="button"
              onClick={startMacroRecording}
              className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                isDark
                  ? 'bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                  : 'bg-rose-600/12 text-rose-700 hover:bg-rose-600/20'
              }`}
            >
              <Circle className="h-3 w-3 fill-current" />
              <span>{t('common:macros.startRecord')}</span>
            </button>
          ) : (
            <div className="space-y-2.5">
              <p className="text-[11px] opacity-75">
                {t('common:macros.recordingLive', { count: macroRecordedMoves.length })}
                <br />
                <span className="opacity-70">{t('common:macros.recordingHint')}</span>
              </p>

              <input
                type="text"
                value={macroName}
                onChange={(e) => setMacroName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && macroRecordedMoves.length > 0) {
                    handleSave();
                  }
                }}
                placeholder={t('common:macros.namePlaceholder')}
                className={`w-full rounded-xl border px-3 py-1.5 text-xs outline-none transition ${
                  isDark
                    ? 'border-white/15 bg-black/30 text-white placeholder:text-slate-500 focus:border-sky-400'
                    : 'border-slate-900/15 bg-white text-slate-900 placeholder:text-slate-400 focus:border-sky-600'
                }`}
              />

              <label className="flex cursor-pointer items-center gap-2 text-[11px] opacity-85">
                <input
                  type="checkbox"
                  checked={simplify}
                  onChange={(e) => setSimplify(e.target.checked)}
                  className="accent-sky-500"
                />
                <span>{t('common:macros.simplify')}</span>
              </label>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={macroRecordedMoves.length === 0}
                  onClick={handleSave}
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    isDark
                      ? 'bg-sky-500/25 text-sky-100 hover:bg-sky-500/40'
                      : 'bg-sky-600 text-white hover:bg-sky-700'
                  }`}
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{t('common:macros.save')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    cancelMacroRecording();
                    setMacroName('');
                  }}
                  className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                    isDark
                      ? 'bg-white/6 text-slate-300 hover:bg-white/12'
                      : 'bg-slate-900/6 text-slate-700 hover:bg-slate-900/12'
                  }`}
                >
                  {t('common:macros.cancel')}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Custom Macros Section */}
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-semibold">{t('common:macros.customSection')}</h3>
            <span className="tabular-nums text-[10px] opacity-55">
              {filteredCustomMacros.length}
            </span>
          </div>

          {filteredCustomMacros.length === 0 ? (
            <p className={`rounded-2xl border px-3 py-4 text-center text-[11px] opacity-60 ${sectionCard}`}>
              {t('common:macros.customEmpty')}
            </p>
          ) : (
            <div className="space-y-2">
              {filteredCustomMacros.map((macro) => (
                <div
                  key={macro.id}
                  onMouseEnter={() => previewMacroAnchor(macro.moves)}
                  onMouseLeave={() => previewMacroAnchor(null)}
                  className={`rounded-2xl border p-3 transition ${itemCard}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">{macro.name}</div>
                      <div className="mt-0.5 text-[10px] opacity-60">
                        {t('common:macros.movesCount', { count: macro.moves.length })}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCustomMacro(macro.id)}
                      title={t('common:macros.delete')}
                      aria-label={t('common:macros.delete')}
                      className={`cursor-pointer rounded-lg p-1 transition ${
                        isDark
                          ? 'text-slate-400 hover:bg-rose-500/20 hover:text-rose-300'
                          : 'text-slate-500 hover:bg-rose-500/15 hover:text-rose-600'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyMacro(macro.moves, false)}
                      className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                        isDark
                          ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/40'
                          : 'bg-sky-600/15 text-sky-700 hover:bg-sky-600/25'
                      }`}
                    >
                      <Play className="h-3 w-3" />
                      <span>{t('common:macros.apply')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyMacro(macro.moves, true)}
                      className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                        isDark
                          ? 'bg-white/8 text-slate-200 hover:bg-white/15'
                          : 'bg-slate-900/6 text-slate-700 hover:bg-slate-900/12'
                      }`}
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{t('common:macros.applyInverse')}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Built-in Macros Section */}
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>{t('common:macros.builtInSection')}</span>
            </h3>
            <span className="tabular-nums text-[10px] opacity-55">{builtInMacros.length}</span>
          </div>

          {builtInMacros.length === 0 ? (
            <p className={`rounded-2xl border px-3 py-4 text-center text-[11px] opacity-60 ${sectionCard}`}>
              {t('common:macros.builtInEmpty')}
            </p>
          ) : (
            <div className="space-y-2">
              {builtInMacros.map((formula) => (
                <div
                  key={formula.id}
                  onMouseEnter={() => previewMacroAnchor(formula.moves)}
                  onMouseLeave={() => previewMacroAnchor(null)}
                  className={`rounded-2xl border p-3 transition ${itemCard}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">
                        {t(`formulas:${formula.titleKey}`)}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            isDark
                              ? 'bg-indigo-500/20 text-indigo-200'
                              : 'bg-indigo-600/12 text-indigo-700'
                          }`}
                        >
                          {t(`formulas:categories.${formula.category}`)}
                        </span>
                        <span className="tabular-nums text-[10px] opacity-60">
                          {t('common:macros.movesCount', { count: formula.moves.length })}
                        </span>
                        {formula.isPure && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              isDark
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-emerald-600/12 text-emerald-700'
                            }`}
                          >
                            {t('formulas:badges.pure')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyMacro(formula.moves, false)}
                      className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                        isDark
                          ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/40'
                          : 'bg-sky-600/15 text-sky-700 hover:bg-sky-600/25'
                      }`}
                    >
                      <Play className="h-3 w-3" />
                      <span>{t('common:macros.apply')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyMacro(formula.moves, true)}
                      className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                        isDark
                          ? 'bg-white/8 text-slate-200 hover:bg-white/15'
                          : 'bg-slate-900/6 text-slate-700 hover:bg-slate-900/12'
                      }`}
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{t('common:macros.applyInverse')}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <p className="px-1 text-center text-[10px] opacity-55">
          {t('common:macros.previewHint')}
        </p>
      </div>
    </aside>
  );
}
