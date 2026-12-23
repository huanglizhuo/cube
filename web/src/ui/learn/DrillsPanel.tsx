import {
  ArrowLeft,
  CheckCircle2,
  FlaskConical,
  Lightbulb,
  Play,
  RotateCcw,
  Shuffle,
  Square,
  Trophy,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DRILLS, getDrillById } from '../../tutorial/drills';
import type { DrillDifficulty } from '../../tutorial/schema';
import { useAppStore } from '../../store/useAppStore';

const DIFFICULTY_STYLES: Record<DrillDifficulty, string> = {
  warmup: 'bg-sky-500/20 text-sky-400 border-sky-400/30',
  easy: 'bg-emerald-500/20 text-emerald-400 border-emerald-400/30',
  medium: 'bg-amber-500/20 text-amber-400 border-amber-400/30',
  challenge: 'bg-rose-500/20 text-rose-400 border-rose-400/30',
};

export function DrillsPanel() {
  const { t } = useTranslation(['common', 'tutorial', 'formulas']);

  const theme = useAppStore((s) => s.theme);
  const activeDrillId = useAppStore((s) => s.activeDrillId);
  const activeDrillInstance = useAppStore((s) => s.activeDrillInstance);
  const completedDrillIds = useAppStore((s) => s.completedDrillIds);
  const drillMovesUsed = useAppStore((s) => s.drillMovesUsed);
  const drillSolved = useAppStore((s) => s.drillSolved);
  const drillDemoPlaying = useAppStore((s) => s.drillDemoPlaying);
  const drillShowHint = useAppStore((s) => s.drillShowHint);
  const isSolved = useAppStore((s) => s.isSolved);
  const learnLoading = useAppStore((s) => s.learnLoading);

  const openDrill = useAppStore((s) => s.openDrill);
  const closeActiveDrill = useAppStore((s) => s.closeActiveDrill);
  const newDrillVariant = useAppStore((s) => s.newDrillVariant);
  const resetActiveDrill = useAppStore((s) => s.resetActiveDrill);
  const watchDrillSolution = useAppStore((s) => s.watchDrillSolution);
  const stopLearnDemo = useAppStore((s) => s.stopLearnDemo);
  const setDrillShowHint = useAppStore((s) => s.setDrillShowHint);
  const openFormulaFromLearn = useAppStore((s) => s.openFormulaFromLearn);

  const isDark = theme === 'dark';
  const sectionCard = isDark
    ? 'border-white/8 bg-white/[0.04]'
    : 'border-slate-900/8 bg-slate-900/[0.03]';

  // ---- Active Drill View ----
  if (activeDrillId) {
    const drill = getDrillById(activeDrillId);
    if (drill) {
      const isCleared = completedDrillIds.includes(drill.id);
      const par = activeDrillInstance
        ? activeDrillInstance.solutionMoves.length
        : drill.parMoves;

      return (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
            <button
              type="button"
              onClick={closeActiveDrill}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                isDark
                  ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-900/8'
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('tutorial:nav.backToDrills')}
            </button>

            {/* Title & Badges */}
            <section className={`space-y-2 rounded-2xl border p-3.5 ${sectionCard}`}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold leading-snug">
                  {t(`tutorial:${drill.titleKey}`)}
                </h3>
                {isCleared && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-slate-500/20 px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                  {drill.puzzleBadge}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${DIFFICULTY_STYLES[drill.difficulty]}`}
                >
                  {t(`tutorial:drills.difficulty.${drill.difficulty}`)}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    activeDrillInstance?.isVariant
                      ? 'bg-violet-500/20 text-violet-400'
                      : 'bg-sky-500/15 text-sky-400'
                  }`}
                >
                  {activeDrillInstance?.isVariant
                    ? t('tutorial:drills.variantBadge', {
                        seed: activeDrillInstance.variantSeed,
                      })
                    : t('tutorial:drills.canonicalBadge')}
                </span>
              </div>

              <p className="text-xs leading-relaxed opacity-85">
                {t(`tutorial:${drill.descKey}`)}
              </p>

              {/* Move counter */}
              <div
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-[11px] font-semibold tabular-nums ${
                  isDark
                    ? 'border-white/10 bg-black/25'
                    : 'border-slate-900/10 bg-white'
                }`}
              >
                <span>
                  {t('tutorial:drills.movesUsed', {
                    moves: drillMovesUsed,
                    par,
                  })}
                </span>
                {drillSolved && (
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t('tutorial:nav.completed')}
                  </span>
                )}
              </div>
            </section>

            {/* Live Solved Celebration Banner */}
            {drillSolved && (
              <div
                className={`flex items-start gap-2.5 rounded-2xl border p-3.5 ${
                  isDark
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                    : 'border-emerald-600/30 bg-emerald-50 text-emerald-900'
                }`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/25 text-emerald-400">
                  <Trophy className="h-4 w-4" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs font-bold">
                    {t('tutorial:drills.solvedTitle')}
                  </div>
                  <p className="text-[11px] leading-relaxed opacity-85">
                    {t('tutorial:drills.solvedDesc', {
                      moves: drillMovesUsed,
                      par,
                    })}
                  </p>
                </div>
              </div>
            )}

            {/* Post-Demo Completion Banner (when solved by Watch Solution, not manual clear) */}
            {isSolved && !drillSolved && !drillDemoPlaying && !learnLoading && (
              <div
                className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${
                  isDark
                    ? 'border-sky-400/35 bg-sky-500/12 text-sky-100'
                    : 'border-sky-600/25 bg-sky-50 text-sky-900'
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-400" />
                <span>{t('tutorial:drills.demoComplete')}</span>
              </div>
            )}

            {/* Collapsible Hint */}
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setDrillShowHint(!drillShowHint)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition ${
                    drillShowHint
                      ? isDark
                        ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                        : 'border-amber-600/40 bg-amber-50 text-amber-800'
                      : isDark
                        ? 'border-white/10 bg-white/5 hover:bg-white/10'
                        : 'border-slate-900/10 bg-white hover:bg-slate-100'
                  }`}
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  {t('tutorial:actions.hintToggle')}
                </button>

                {drill.linkedFormulaId && (
                  <button
                    type="button"
                    onClick={() => openFormulaFromLearn(drill.linkedFormulaId!)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition ${
                      isDark
                        ? 'border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25'
                        : 'border-violet-600/35 bg-violet-50 text-violet-800 hover:bg-violet-100'
                    }`}
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    {t('tutorial:actions.hintFormula')}
                  </button>
                )}
              </div>

              {drillShowHint && (
                <div
                  className={`rounded-xl border p-3 text-[11px] leading-relaxed ${
                    isDark
                      ? 'border-amber-400/30 bg-amber-500/10 text-amber-100'
                      : 'border-amber-600/25 bg-amber-50 text-amber-900'
                  }`}
                >
                  {t(`tutorial:${drill.hintKey}`)}
                </div>
              )}
            </div>
          </div>

          {/* Drill Footer Controls */}
          <div
            className={`shrink-0 space-y-2 border-t px-3.5 py-3 ${
              isDark ? 'border-white/10 bg-slate-950/35' : 'border-slate-900/10 bg-slate-50/80'
            }`}
          >
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={learnLoading}
                onClick={resetActiveDrill}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
                  isDark
                    ? 'border-white/10 bg-white/5 hover:bg-white/12'
                    : 'border-slate-900/10 bg-white hover:bg-slate-100'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('tutorial:actions.resetDrill')}
              </button>
              <button
                type="button"
                disabled={learnLoading}
                onClick={newDrillVariant}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
                  isDark
                    ? 'border-violet-400/40 bg-violet-500/20 text-violet-100 hover:bg-violet-500/30'
                    : 'border-violet-600/35 bg-violet-50 text-violet-800 hover:bg-violet-100'
                }`}
              >
                <Shuffle className="h-3.5 w-3.5" />
                {t('tutorial:actions.newVariant')}
              </button>
            </div>

            {drillDemoPlaying ? (
              <button
                type="button"
                onClick={stopLearnDemo}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2 text-xs font-bold text-slate-950 shadow transition hover:bg-amber-400"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                {t('tutorial:actions.stopDemo')}
              </button>
            ) : (
              <button
                type="button"
                disabled={learnLoading}
                onClick={watchDrillSolution}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2 text-xs font-bold text-white shadow transition hover:bg-sky-400"
              >
                <Play className="h-3.5 w-3.5" />
                {t('tutorial:actions.watchSolution')}
              </button>
            )}
          </div>
        </div>
      );
    }
  }

  // ---- Drill Cards Overview ----
  const clearedCount = DRILLS.filter((d) => completedDrillIds.includes(d.id)).length;
  const pct = DRILLS.length > 0 ? Math.round((clearedCount / DRILLS.length) * 100) : 0;

  return (
    <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
      <div className={`space-y-2 rounded-2xl border p-3 ${sectionCard}`}>
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span>{t('tutorial:progress.drills', { done: clearedCount, total: DRILLS.length })}</span>
          <span className="tabular-nums text-emerald-400">{pct}%</span>
        </div>
        <div className={`h-1.5 w-full overflow-hidden rounded-full ${isDark ? 'bg-white/10' : 'bg-slate-900/10'}`}>
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-[11px] opacity-65">{t('tutorial:drills.subtitle')}</p>
      </div>

      <div className="space-y-2">
        {DRILLS.map((drill) => {
          const cleared = completedDrillIds.includes(drill.id);
          return (
            <button
              key={drill.id}
              type="button"
              onClick={() => void openDrill(drill.id)}
              className={`w-full cursor-pointer rounded-2xl border p-3 text-left transition ${
                isDark
                  ? 'border-white/8 bg-white/[0.03] hover:border-sky-400/40 hover:bg-white/[0.07]'
                  : 'border-slate-900/8 bg-slate-50/75 hover:border-sky-500/40 hover:bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-bold leading-snug">
                  {t(`tutorial:${drill.titleKey}`)}
                </span>
                {cleared ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <span className="shrink-0 rounded-md bg-slate-500/20 px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                    {drill.puzzleBadge}
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full border px-1.5 py-0.2 text-[9px] font-semibold ${DIFFICULTY_STYLES[drill.difficulty]}`}
                >
                  {t(`tutorial:drills.difficulty.${drill.difficulty}`)}
                </span>
                {cleared && (
                  <span className="rounded-md bg-slate-500/20 px-1.5 py-0.2 text-[9px] font-bold tabular-nums">
                    {drill.puzzleBadge}
                  </span>
                )}
                <span className="ml-auto text-[10px] tabular-nums opacity-60">
                  {t('formulas:badges.moves', { count: drill.parMoves })}
                </span>
              </div>

              <p className="mt-1.5 text-[11px] leading-relaxed opacity-70">
                {t(`tutorial:${drill.descKey}`)}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
