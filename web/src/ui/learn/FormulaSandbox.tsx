import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  FlaskConical,
  Gauge,
  GraduationCap,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Sparkles,
  Waypoints,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FORMULA_CATEGORIES,
  FORMULAS,
  getFormulaById,
  type FormulaCategory,
} from '../../tutorial/formulas';
import {
  getFormulaGripFace,
  getFormulaSliceIndex,
  useAppStore,
} from '../../store/useAppStore';
import { getColorLabel } from '../helpers';
import { SheetHandle } from '../common/SheetHandle';

const CATEGORY_COLORS: Record<FormulaCategory, string> = {
  basics: 'bg-sky-500/20 text-sky-400 border-sky-400/30',
  edges_2c: 'bg-emerald-500/20 text-emerald-400 border-emerald-400/30',
  corners_3c: 'bg-amber-500/20 text-amber-400 border-amber-400/30',
  hyper_4c: 'bg-violet-500/20 text-violet-400 border-violet-400/30',
};

export function FormulaSandbox() {
  const { t } = useTranslation(['common', 'formulas', 'puzzle']);

  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const mobileSheetExpanded = useAppStore((s) => s.mobileSheetExpanded);
  const theme = useAppStore((s) => s.theme);
  const formulaCategory = useAppStore((s) => s.formulaCategory);
  const activeFormulaId = useAppStore((s) => s.activeFormulaId);
  const formulaMoves = useAppStore((s) => s.formulaMoves);
  const formulaDiff = useAppStore((s) => s.formulaDiff);
  const formulaStep = useAppStore((s) => s.formulaStep);
  const formulaDiffFocus = useAppStore((s) => s.formulaDiffFocus);
  const formulaShowArrows = useAppStore((s) => s.formulaShowArrows);
  const formulaInverse = useAppStore((s) => s.formulaInverse);
  const formulaSlowMo = useAppStore((s) => s.formulaSlowMo);
  const formulaPlaying = useAppStore((s) => s.formulaPlaying);
  const formulaFollowAlong = useAppStore((s) => s.formulaFollowAlong);
  const formulaFollowDone = useAppStore((s) => s.formulaFollowDone);
  const formulaFaceColors = useAppStore((s) => s.formulaFaceColors);
  const formulaLoading = useAppStore((s) => s.formulaLoading);

  const closeDrawer = useAppStore((s) => s.closeDrawer);
  const setFormulaCategory = useAppStore((s) => s.setFormulaCategory);
  const selectFormula = useAppStore((s) => s.selectFormula);
  const setFormulaDiffFocus = useAppStore((s) => s.setFormulaDiffFocus);
  const setFormulaShowArrows = useAppStore((s) => s.setFormulaShowArrows);
  const setFormulaInverse = useAppStore((s) => s.setFormulaInverse);
  const setFormulaSlowMo = useAppStore((s) => s.setFormulaSlowMo);
  const setFormulaStep = useAppStore((s) => s.setFormulaStep);
  const formulaStepForward = useAppStore((s) => s.formulaStepForward);
  const formulaStepBack = useAppStore((s) => s.formulaStepBack);
  const formulaReset = useAppStore((s) => s.formulaReset);
  const setFormulaPlaying = useAppStore((s) => s.setFormulaPlaying);
  const setFormulaFollowAlong = useAppStore((s) => s.setFormulaFollowAlong);

  const activePillRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activePillRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [formulaStep]);

  if (activeDrawer !== 'formulas') return null;

  const isDark = theme === 'dark';
  const activeFormula = getFormulaById(activeFormulaId) ?? FORMULAS[0];
  const filteredFormulas =
    formulaCategory === 'all'
      ? FORMULAS
      : FORMULAS.filter((f) => f.category === formulaCategory);

  const totalSteps = formulaMoves.length;
  const isBefore = formulaStep === 0;
  const isAfter = formulaStep === totalSteps;

  const sectionCard = isDark
    ? 'border-white/8 bg-white/[0.04]'
    : 'border-slate-900/8 bg-slate-900/[0.03]';

  const nextMove =
    formulaFollowAlong && !formulaFollowDone && formulaStep < totalSteps
      ? formulaMoves[formulaStep]
      : null;

  const nextFaceIdx = nextMove ? getFormulaGripFace(activeFormula.id, nextMove) : 0;
  const nextCellName = nextMove ? getColorLabel(t, 8, nextFaceIdx) : '';
  const nextLayer = nextMove ? getFormulaSliceIndex(nextMove) : 1;
  const nextDir = nextMove
    ? nextMove.dir >= 0
      ? t('formulas:dirCW')
      : t('formulas:dirCCW')
    : '';

  return (
    <aside
      aria-label={t('formulas:title')}
      className={`fixed inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden rounded-t-3xl border border-b-0 pb-[env(safe-area-inset-bottom)] shadow-2xl backdrop-blur-2xl transition-[height] duration-300 ease-out animate-sheet-in md:inset-x-auto md:bottom-3 md:right-3 md:top-[68px] md:h-auto md:w-[min(416px,calc(100vw-1.5rem))] md:rounded-3xl md:border-b md:pb-0 md:animate-drawer-in ${
        mobileSheetExpanded ? 'h-[84dvh]' : 'h-[46dvh]'
      } ${
        isDark
          ? 'border-white/12 bg-slate-900/90 text-slate-100'
          : 'border-slate-900/12 bg-white/94 text-slate-900'
      }`}
    >
      <SheetHandle />
      {/* Header */}
      <div
        className={`flex shrink-0 items-center justify-between border-b px-4 py-2 md:py-3 ${
          isDark ? 'border-white/10' : 'border-slate-900/10'
        }`}
      >
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/20 text-violet-400">
            <FlaskConical className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold leading-tight">{t('formulas:title')}</h2>
            <p className="text-[10px] opacity-60">{t('formulas:subtitle')}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={closeDrawer}
          aria-label={t('common:nav.close')}
          className={`cursor-pointer rounded-xl p-1.5 transition ${
            isDark
              ? 'text-slate-400 hover:bg-white/10 hover:text-white'
              : 'text-slate-500 hover:bg-slate-900/8'
          }`}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain p-3.5">
        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-1">
          {(['all', ...FORMULA_CATEGORIES] as const).map((cat) => {
            const active = formulaCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFormulaCategory(cat)}
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? isDark
                      ? 'border-violet-400/60 bg-violet-500/25 text-violet-100'
                      : 'border-violet-600 bg-violet-600 text-white'
                    : isDark
                      ? 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      : 'border-slate-900/10 bg-slate-900/4 text-slate-600 hover:bg-slate-900/10'
                }`}
              >
                {t(`formulas:categories.${cat}`)}
              </button>
            );
          })}
        </div>

        {/* Formula Cards List */}
        <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
          {filteredFormulas.length === 0 ? (
            <p className="py-4 text-center text-xs opacity-60">{t('formulas:emptyCategory')}</p>
          ) : (
            filteredFormulas.map((f) => {
              const selected = f.id === activeFormula.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => void selectFormula(f.id)}
                  className={`w-full cursor-pointer rounded-2xl border p-2.5 text-left transition ${
                    selected
                      ? isDark
                        ? 'border-sky-400/60 bg-sky-500/15 shadow-sm'
                        : 'border-sky-600 bg-sky-50 shadow-sm'
                      : isDark
                        ? 'border-white/8 bg-white/[0.03] hover:bg-white/[0.07]'
                        : 'border-slate-900/8 bg-slate-50/70 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold leading-snug">
                      {t(`formulas:${f.titleKey}`)}
                    </span>
                    <span className="shrink-0 rounded-md bg-slate-500/20 px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                      {f.puzzleBadge}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <span
                      className={`rounded-full border px-1.5 py-0.2 text-[9px] font-semibold ${CATEGORY_COLORS[f.category]}`}
                    >
                      {t(`formulas:categories.${f.category}`)}
                    </span>
                    {f.isPure && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/20 px-1.5 py-0.2 text-[9px] font-semibold text-emerald-400">
                        <Sparkles className="h-2.5 w-2.5" />
                        {t('formulas:badges.pure')}
                      </span>
                    )}
                    <span className="text-[10px] font-medium tabular-nums opacity-60">
                      {t('formulas:badges.moves', { count: f.moves.length })}
                    </span>
                    <span className="ml-auto font-mono text-[10px] opacity-60">
                      {f.notationHint}
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] leading-relaxed opacity-70">
                    {t(`formulas:${f.descKey}`)}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Active Formula Diff Inspector */}
        <section className={`space-y-2.5 rounded-2xl border p-3 ${sectionCard}`}>
          {/* Before / After Segmented Switch */}
          <div className="flex items-center gap-2">
            <div
              className={`grid flex-1 grid-cols-2 rounded-xl p-0.5 ${
                isDark ? 'bg-black/35' : 'bg-slate-900/8'
              }`}
            >
              <button
                type="button"
                disabled={formulaLoading}
                onClick={() => {
                  setFormulaPlaying(false);
                  if (formulaFollowAlong) setFormulaFollowAlong(false);
                  setFormulaStep(0, { animate: false });
                }}
                className={`cursor-pointer rounded-lg py-1.5 text-xs font-bold transition ${
                  isBefore
                    ? isDark
                      ? 'bg-slate-700 text-white shadow'
                      : 'bg-white text-slate-900 shadow'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                {t('formulas:before')}
              </button>
              <button
                type="button"
                disabled={formulaLoading}
                onClick={() => {
                  setFormulaPlaying(false);
                  if (formulaFollowAlong) setFormulaFollowAlong(false);
                  setFormulaStep(totalSteps, { animate: false });
                }}
                className={`cursor-pointer rounded-lg py-1.5 text-xs font-bold transition ${
                  isAfter
                    ? isDark
                      ? 'bg-sky-500/80 text-white shadow'
                      : 'bg-sky-600 text-white shadow'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                {t('formulas:after')}
              </button>
            </div>
          </div>

          {/* Diff Focus & 3D Cycle Arrows Toggles */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setFormulaDiffFocus(!formulaDiffFocus)}
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-1.5 text-[11px] font-semibold transition ${
                formulaDiffFocus
                  ? isDark
                    ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                    : 'border-sky-600 bg-sky-50 text-sky-700'
                  : isDark
                    ? 'border-white/10 bg-white/4 opacity-65'
                    : 'border-slate-900/10 bg-white opacity-65'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              {t('formulas:diffFocus')}
            </button>
            <button
              type="button"
              onClick={() => setFormulaShowArrows(!formulaShowArrows)}
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-1.5 text-[11px] font-semibold transition ${
                formulaShowArrows
                  ? isDark
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                    : 'border-cyan-600 bg-cyan-50 text-cyan-700'
                  : isDark
                    ? 'border-white/10 bg-white/4 opacity-65'
                    : 'border-slate-900/10 bg-white opacity-65'
              }`}
            >
              <Waypoints className="h-3.5 w-3.5" />
              {t('formulas:cycleArrows')}
            </button>
          </div>

          {/* Auto-generated Localized Diff Summary Badge */}
          {formulaDiff && (
            <div
              className={`flex flex-wrap items-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] ${
                isDark
                  ? 'border-white/10 bg-black/25 text-slate-200'
                  : 'border-slate-900/10 bg-white text-slate-800'
              }`}
            >
              {formulaDiff.cycleCounts.map((c) => (
                <span
                  key={`c-${c.length}-${c.colorCount}`}
                  className="rounded-md bg-cyan-500/20 px-1.5 py-0.5 font-semibold text-cyan-400"
                >
                  {t('formulas:summary.cyclePart', {
                    count: c.count,
                    length: c.length,
                    colors: c.colorCount,
                  })}
                </span>
              ))}
              {formulaDiff.flipCountsByColor.map((f) => (
                <span
                  key={`f-${f.colorCount}`}
                  className="rounded-md bg-orange-500/20 px-1.5 py-0.5 font-semibold text-orange-400"
                >
                  {t('formulas:summary.flipPart', {
                    count: f.count,
                    colors: f.colorCount,
                  })}
                </span>
              ))}
              <span className="opacity-65">
                {t('formulas:summary.unchanged', { count: formulaDiff.unchangedCount })}
              </span>
            </div>
          )}
        </section>

        {/* Step Timeline */}
        <section className={`space-y-2 rounded-2xl border p-3 ${sectionCard}`}>
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold opacity-80">{t('formulas:stepTimeline')}</span>
            <span className="tabular-nums font-semibold text-sky-400">
              {t('formulas:stepProgress', { current: formulaStep, total: totalSteps })}
            </span>
          </div>

          <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto pr-0.5">
            {formulaMoves.map((m, idx) => {
              const faceIdx = getFormulaGripFace(activeFormula.id, m);
              const colorHex = formulaFaceColors[faceIdx] ?? '#94a3b8';
              const layer = getFormulaSliceIndex(m);
              const isDone = idx < formulaStep;
              const isNext = idx === formulaStep;

              return (
                <button
                  key={`${activeFormula.id}-${formulaInverse ? 'inv' : 'fwd'}-${idx}`}
                  ref={isNext ? activePillRef : undefined}
                  type="button"
                  onClick={() => {
                    setFormulaPlaying(false);
                    setFormulaStep(idx + 1, { animate: false });
                  }}
                  title={`${idx + 1}. ${getColorLabel(t, 8, faceIdx)} ${t('formulas:layerShort', { index: layer })} ${
                    m.dir >= 0 ? t('formulas:dirCW') : t('formulas:dirCCW')
                  }`}
                  className={`flex cursor-pointer items-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] font-bold transition ${
                    isNext && formulaFollowAlong
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200 ring-1 ring-amber-400'
                      : isNext
                        ? isDark
                          ? 'border-sky-400/70 bg-sky-500/20 text-sky-100'
                          : 'border-sky-600 bg-sky-100 text-sky-800'
                        : isDone
                          ? isDark
                            ? 'border-white/15 bg-white/10 opacity-95'
                            : 'border-slate-900/15 bg-white opacity-95'
                          : isDark
                            ? 'border-white/8 bg-white/[0.03] opacity-55 hover:opacity-90'
                            : 'border-slate-900/8 bg-slate-100 opacity-60 hover:opacity-95'
                  }`}
                >
                  <span className="tabular-nums opacity-60">{idx + 1}</span>
                  <span
                    className="h-2.5 w-2.5 rounded-sm border border-black/20"
                    style={{ backgroundColor: colorHex }}
                  />
                  {layer > 1 && (
                    <span className="opacity-75">
                      {t('formulas:layerShort', { index: layer })}
                    </span>
                  )}
                  {m.dir >= 0 ? (
                    <RotateCw className="h-2.5 w-2.5" />
                  ) : (
                    <RotateCcw className="h-2.5 w-2.5" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Follow-Along Live Prompt */}
          {formulaFollowAlong && (
            <div
              className={`rounded-xl border px-2.5 py-2 text-[11px] font-medium ${
                formulaFollowDone
                  ? isDark
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-emerald-600/35 bg-emerald-50 text-emerald-800'
                  : isDark
                    ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                    : 'border-amber-600/35 bg-amber-50 text-amber-800'
              }`}
            >
              {formulaFollowDone ? (
                t('formulas:followAlongDone', {
                  name: t(`formulas:${activeFormula.titleKey}`),
                  total: totalSteps,
                })
              ) : (
                <div className="flex items-center gap-2">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded border border-white/40"
                    style={{ backgroundColor: formulaFaceColors[nextFaceIdx] ?? '#94a3b8' }}
                  />
                  <span>
                    {t('formulas:followAlongPrompt', {
                      step: formulaStep + 1,
                      total: totalSteps,
                      cell: nextCellName,
                      layer: nextLayer,
                      dir: nextDir,
                    })}
                  </span>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Footer Playback Controls */}
      <div
        className={`shrink-0 space-y-2 border-t px-3.5 py-3 ${
          isDark ? 'border-white/10 bg-slate-950/35' : 'border-slate-900/10 bg-slate-50/80'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={formulaReset}
            title={t('formulas:reset')}
            aria-label={t('formulas:reset')}
            className={`cursor-pointer rounded-xl border p-2 transition ${
              isDark
                ? 'border-white/10 bg-white/5 hover:bg-white/12'
                : 'border-slate-900/10 bg-white hover:bg-slate-100'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={formulaStep <= 0}
            onClick={() => {
              setFormulaPlaying(false);
              formulaStepBack();
            }}
            title={t('formulas:stepBack')}
            aria-label={t('formulas:stepBack')}
            className={`cursor-pointer rounded-xl border p-2 transition disabled:cursor-not-allowed disabled:opacity-35 ${
              isDark
                ? 'border-white/10 bg-white/5 hover:bg-white/12'
                : 'border-slate-900/10 bg-white hover:bg-slate-100'
            }`}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setFormulaPlaying(!formulaPlaying)}
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2 text-xs font-bold text-white shadow transition hover:bg-sky-400"
          >
            {formulaPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                {t('formulas:pause')}
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                {t('formulas:play')}
              </>
            )}
          </button>

          <button
            type="button"
            disabled={formulaStep >= totalSteps}
            onClick={() => {
              setFormulaPlaying(false);
              formulaStepForward();
            }}
            title={t('formulas:stepForward')}
            aria-label={t('formulas:stepForward')}
            className={`cursor-pointer rounded-xl border p-2 transition disabled:cursor-not-allowed disabled:opacity-35 ${
              isDark
                ? 'border-white/10 bg-white/5 hover:bg-white/12'
                : 'border-slate-900/10 bg-white hover:bg-slate-100'
            }`}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setFormulaSlowMo(!formulaSlowMo)}
            title={t('formulas:slowMo')}
            className={`flex cursor-pointer items-center gap-0.5 rounded-xl border px-2 py-2 text-[10px] font-bold transition ${
              formulaSlowMo
                ? isDark
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                  : 'border-amber-600 bg-amber-100 text-amber-800'
                : isDark
                  ? 'border-white/10 bg-white/5 opacity-70 hover:opacity-100'
                  : 'border-slate-900/10 bg-white opacity-70 hover:opacity-100'
            }`}
          >
            <Gauge className="h-3 w-3" />
            {t('formulas:slowMo')}
          </button>

          <button
            type="button"
            onClick={() => setFormulaInverse(!formulaInverse)}
            title={t('formulas:inverse')}
            className={`flex cursor-pointer items-center gap-1 rounded-xl border px-2 py-2 text-[10px] font-bold transition ${
              formulaInverse
                ? isDark
                  ? 'border-violet-400/60 bg-violet-500/25 text-violet-200'
                  : 'border-violet-600 bg-violet-100 text-violet-800'
                : isDark
                  ? 'border-white/10 bg-white/5 opacity-70 hover:opacity-100'
                  : 'border-slate-900/10 bg-white opacity-70 hover:opacity-100'
            }`}
          >
            <ArrowLeftRight className="h-3 w-3" />
            {t('formulas:inverse')}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setFormulaFollowAlong(!formulaFollowAlong)}
          className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition ${
            formulaFollowAlong
              ? isDark
                ? 'border-amber-400/60 bg-amber-500/25 text-amber-200 hover:bg-amber-500/35'
                : 'border-amber-600 bg-amber-100 text-amber-900 hover:bg-amber-200'
              : isDark
                ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                : 'border-emerald-600/40 bg-emerald-600/12 text-emerald-700 hover:bg-emerald-600/20'
          }`}
        >
          <GraduationCap className="h-4 w-4" />
          {formulaFollowAlong ? t('formulas:followAlongStop') : t('formulas:followAlong')}
        </button>
      </div>
    </aside>
  );
}
