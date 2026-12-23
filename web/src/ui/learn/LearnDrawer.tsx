import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  FlaskConical,
  Lightbulb,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Target,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  ALL_LESSONS,
  CURRICULUM_MODULES,
  getLessonById,
} from '../../tutorial/curriculum';
import type { ModuleAccent, StepGoal } from '../../tutorial/schema';
import { useAppStore } from '../../store/useAppStore';
import { SheetHandle } from '../common/SheetHandle';
import { DrillsPanel } from './DrillsPanel';

const ACCENT_STYLES: Record<ModuleAccent, string> = {
  sky: 'bg-sky-500/20 text-sky-400 border-sky-400/30',
  emerald: 'bg-emerald-500/20 text-emerald-400 border-emerald-400/30',
  amber: 'bg-amber-500/20 text-amber-400 border-amber-400/30',
  violet: 'bg-violet-500/20 text-violet-400 border-violet-400/30',
  rose: 'bg-rose-500/20 text-rose-400 border-rose-400/30',
};

export function LearnDrawer() {
  const { t } = useTranslation(['common', 'tutorial']);

  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const mobileSheetExpanded = useAppStore((s) => s.mobileSheetExpanded);
  const theme = useAppStore((s) => s.theme);
  const learnTab = useAppStore((s) => s.learnTab);
  const activeLessonId = useAppStore((s) => s.activeLessonId);
  const activeStepIndex = useAppStore((s) => s.activeStepIndex);
  const completedLessonIds = useAppStore((s) => s.completedLessonIds);
  const learnStepGoalMet = useAppStore((s) => s.learnStepGoalMet);
  const learnDemoPlaying = useAppStore((s) => s.learnDemoPlaying);
  const learnLoading = useAppStore((s) => s.learnLoading);

  const closeDrawer = useAppStore((s) => s.closeDrawer);
  const setLearnTab = useAppStore((s) => s.setLearnTab);
  const startTour = useAppStore((s) => s.startTour);
  const openLesson = useAppStore((s) => s.openLesson);
  const closeActiveLesson = useAppStore((s) => s.closeActiveLesson);
  const setLessonStep = useAppStore((s) => s.setLessonStep);
  const resetLessonStep = useAppStore((s) => s.resetLessonStep);
  const watchLessonDemo = useAppStore((s) => s.watchLessonDemo);
  const stopLearnDemo = useAppStore((s) => s.stopLearnDemo);
  const completeActiveLesson = useAppStore((s) => s.completeActiveLesson);
  const openFormulaFromLearn = useAppStore((s) => s.openFormulaFromLearn);

  if (activeDrawer !== 'learn') return null;

  const isDark = theme === 'dark';
  const sectionCard = isDark
    ? 'border-white/8 bg-white/[0.04]'
    : 'border-slate-900/8 bg-slate-900/[0.03]';

  const activeLesson = activeLessonId ? getLessonById(activeLessonId) : undefined;
  const activeStep = activeLesson?.steps[activeStepIndex];

  const getGoalText = (goal: StepGoal, met: boolean): string => {
    switch (goal.type) {
      case 'read':
        return met ? t('tutorial:goals.readDone') : t('tutorial:goals.read');
      case 'solved':
        return met ? t('tutorial:goals.solvedDone') : t('tutorial:goals.solvedWaiting');
      case 'colorCountSolved':
        return met
          ? t('tutorial:goals.colorDone', { count: goal.colorCount })
          : t('tutorial:goals.colorWaiting', { count: goal.colorCount });
      case 'anyTwist':
        return met ? t('tutorial:goals.twistDone') : t('tutorial:goals.twistWaiting');
      case 'centerCellChanged':
        return met ? t('tutorial:goals.cellDone') : t('tutorial:goals.cellWaiting');
      case 'filterUsed':
        return met ? t('tutorial:goals.filterDone') : t('tutorial:goals.filterWaiting');
    }
  };

  const totalLessons = ALL_LESSONS.length;
  const completedCount = ALL_LESSONS.filter((l) => completedLessonIds.includes(l.id)).length;
  const overallPct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  return (
    <aside
      aria-label={t('tutorial:title')}
      className={`fixed inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden rounded-t-3xl border border-b-0 pb-[env(safe-area-inset-bottom)] shadow-2xl backdrop-blur-2xl transition-[height] duration-300 ease-out animate-sheet-in md:inset-x-auto md:bottom-3 md:right-3 md:top-[68px] md:h-auto md:w-[min(400px,calc(100vw-1.5rem))] md:rounded-3xl md:border-b md:pb-0 md:animate-drawer-in ${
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
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <BookOpen className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold leading-tight">{t('tutorial:title')}</h2>
            <p className="text-[10px] opacity-60">{t('tutorial:subtitle')}</p>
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

      {/* Top Segmented Tabs + Replay 4D Tour */}
      <div
        className={`flex shrink-0 items-center gap-2 border-b px-3.5 py-2.5 ${
          isDark ? 'border-white/8' : 'border-slate-900/8'
        }`}
      >
        <div
          className={`grid flex-1 grid-cols-2 rounded-xl p-0.5 ${
            isDark ? 'bg-black/35' : 'bg-slate-900/8'
          }`}
        >
          <button
            type="button"
            onClick={() => setLearnTab('courses')}
            className={`flex cursor-pointer items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-bold transition ${
              learnTab === 'courses'
                ? isDark
                  ? 'bg-emerald-500/80 text-white shadow'
                  : 'bg-emerald-600 text-white shadow'
                : 'opacity-65 hover:opacity-100'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            {t('tutorial:tabs.courses')}
          </button>
          <button
            type="button"
            onClick={() => setLearnTab('drills')}
            className={`flex cursor-pointer items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-bold transition ${
              learnTab === 'drills'
                ? isDark
                  ? 'bg-sky-500/85 text-white shadow'
                  : 'bg-sky-600 text-white shadow'
                : 'opacity-65 hover:opacity-100'
            }`}
          >
            <Target className="h-3.5 w-3.5" />
            {t('tutorial:tabs.drills')}
          </button>
        </div>

        <button
          type="button"
          onClick={startTour}
          title={t('tutorial:startTour')}
          className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
            isDark
              ? 'border-sky-400/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
              : 'border-sky-600/30 bg-sky-50 text-sky-800 hover:bg-sky-100'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t('tutorial:startTour')}</span>
        </button>
      </div>

      {/* Main Content Area */}
      {learnTab === 'drills' ? (
        <DrillsPanel />
      ) : activeLesson && activeStep ? (
        /* ---- Active Lesson Step View ---- */
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain p-3.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={closeActiveLesson}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  isDark
                    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                    : 'text-slate-600 hover:bg-slate-900/8'
                }`}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t('tutorial:nav.backToCourses')}
              </button>
              <span className="rounded-md bg-slate-500/20 px-2 py-0.5 text-[10px] font-bold tabular-nums">
                {t('tutorial:nav.stepOf', {
                  current: activeStepIndex + 1,
                  total: activeLesson.steps.length,
                })}
              </span>
            </div>

            {/* Step Progress Dots */}
            <div className="flex items-center gap-1">
              {activeLesson.steps.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => void setLessonStep(idx)}
                  aria-label={t('tutorial:nav.stepOf', {
                    current: idx + 1,
                    total: activeLesson.steps.length,
                  })}
                  className={`h-1.5 flex-1 cursor-pointer rounded-full transition ${
                    idx === activeStepIndex
                      ? 'bg-emerald-400'
                      : idx < activeStepIndex
                        ? 'bg-emerald-500/45'
                        : isDark
                          ? 'bg-white/12 hover:bg-white/25'
                          : 'bg-slate-900/12 hover:bg-slate-900/25'
                  }`}
                />
              ))}
            </div>

            {/* Step Content Card */}
            <section className={`space-y-2.5 rounded-2xl border p-3.5 ${sectionCard}`}>
              <div className="text-[11px] font-semibold opacity-60">
                {t(`tutorial:${activeLesson.titleKey}`)}
              </div>
              <h3 className="text-sm font-bold leading-snug">
                {t(`tutorial:${activeStep.titleKey}`)}
              </h3>
              <p className="whitespace-pre-line text-xs leading-relaxed opacity-85">
                {t(`tutorial:${activeStep.descKey}`)}
              </p>

              {/* 3D -> 4D Transfer Tip Callout */}
              {activeStep.tipKey && (
                <div
                  className={`flex items-start gap-2 rounded-xl border p-2.5 text-[11px] leading-relaxed ${
                    isDark
                      ? 'border-amber-400/30 bg-amber-500/10 text-amber-100'
                      : 'border-amber-600/25 bg-amber-50 text-amber-900'
                  }`}
                >
                  <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wide text-amber-400">
                      {t('tutorial:tips.label')}
                    </div>
                    <p className="mt-0.5 opacity-90">{t(`tutorial:${activeStep.tipKey}`)}</p>
                  </div>
                </div>
              )}
            </section>

            {/* Live Goal Status Pill */}
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                learnStepGoalMet
                  ? isDark
                    ? 'border-emerald-400/45 bg-emerald-500/18 text-emerald-200'
                    : 'border-emerald-600/35 bg-emerald-50 text-emerald-800'
                  : isDark
                    ? 'border-sky-400/35 bg-sky-500/12 text-sky-200'
                    : 'border-sky-600/25 bg-sky-50 text-sky-800'
              }`}
            >
              {learnStepGoalMet ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 animate-pulse text-sky-400" />
              )}
              <span>{getGoalText(activeStep.goal, learnStepGoalMet)}</span>
            </div>

            {/* Utility Actions Row */}
            <div className="flex flex-wrap gap-1.5">
              {activeStep.setupMoves.length > 0 && (
                <button
                  type="button"
                  disabled={learnLoading}
                  onClick={resetLessonStep}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition ${
                    isDark
                      ? 'border-white/10 bg-white/5 hover:bg-white/12'
                      : 'border-slate-900/10 bg-white hover:bg-slate-100'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t('tutorial:actions.resetStep')}
                </button>
              )}

              {activeStep.demoMoves.length > 0 && (
                learnDemoPlaying ? (
                  <button
                    type="button"
                    onClick={stopLearnDemo}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 transition hover:bg-amber-400"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    {t('tutorial:actions.stopDemo')}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={learnLoading}
                    onClick={watchLessonDemo}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:bg-sky-400"
                  >
                    <Play className="h-3 w-3" />
                    {t('tutorial:actions.watchDemo')}
                  </button>
                )
              )}

              {(activeStep.linkedFormulaId ?? activeLesson.linkedFormulaId) && (
                <button
                  type="button"
                  onClick={() =>
                    openFormulaFromLearn(
                      (activeStep.linkedFormulaId ?? activeLesson.linkedFormulaId)!,
                    )
                  }
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition ${
                    isDark
                      ? 'border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25'
                      : 'border-violet-600/35 bg-violet-50 text-violet-800 hover:bg-violet-100'
                  }`}
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  {t('tutorial:actions.openFormula')}
                </button>
              )}
            </div>
          </div>

          {/* Step Footer Navigation */}
          <div
            className={`flex shrink-0 items-center gap-2 border-t px-3.5 py-3 ${
              isDark ? 'border-white/10 bg-slate-950/35' : 'border-slate-900/10 bg-slate-50/80'
            }`}
          >
            <button
              type="button"
              disabled={activeStepIndex <= 0}
              onClick={() => void setLessonStep(activeStepIndex - 1)}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-35 ${
                isDark
                  ? 'border-white/10 bg-white/5 hover:bg-white/12'
                  : 'border-slate-900/10 bg-white hover:bg-slate-100'
              }`}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {t('tutorial:nav.prev')}
            </button>

            {activeStepIndex < activeLesson.steps.length - 1 ? (
              <button
                type="button"
                onClick={() => void setLessonStep(activeStepIndex + 1)}
                className={`flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold text-white shadow transition ${
                  learnStepGoalMet
                    ? 'bg-emerald-500 hover:bg-emerald-400'
                    : 'bg-sky-500 hover:bg-sky-400'
                }`}
              >
                <span>{t('tutorial:nav.next')}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  completeActiveLesson();
                  closeActiveLesson();
                }}
                className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-xs font-bold text-white shadow transition hover:bg-emerald-400"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t('tutorial:nav.completeLesson')}
              </button>
            )}
          </div>
        </div>
      ) : (
        /* ---- Modules & Lessons Overview ---- */
        <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain p-3.5">
          {/* Overall Progress Bar */}
          <div className={`space-y-2 rounded-2xl border p-3 ${sectionCard}`}>
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span>
                {t('tutorial:progress.overall', {
                  done: completedCount,
                  total: totalLessons,
                })}
              </span>
              <span className="tabular-nums text-emerald-400">{overallPct}%</span>
            </div>
            <div
              className={`h-1.5 w-full overflow-hidden rounded-full ${
                isDark ? 'bg-white/10' : 'bg-slate-900/10'
              }`}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-300"
                style={{ width: `${overallPct}%` }}
              />
            </div>
          </div>

          {/* 5 Curriculum Modules */}
          {CURRICULUM_MODULES.map((mod) => {
            const modDone = mod.lessons.filter((l) =>
              completedLessonIds.includes(l.id),
            ).length;
            return (
              <section
                key={mod.id}
                className={`space-y-2 rounded-2xl border p-3 ${sectionCard}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded-md border px-1.5 py-0.2 text-[9px] font-bold tabular-nums ${ACCENT_STYLES[mod.accent]}`}
                      >
                        {mod.puzzleBadge}
                      </span>
                      <span className="text-[10px] font-semibold tabular-nums opacity-60">
                        {t('tutorial:progress.moduleCount', {
                          done: modDone,
                          total: mod.lessons.length,
                        })}
                      </span>
                    </div>
                    <h3 className="mt-1 text-xs font-bold leading-snug">
                      {t(`tutorial:${mod.titleKey}`)}
                    </h3>
                    <p className="mt-0.5 text-[10px] leading-relaxed opacity-65">
                      {t(`tutorial:${mod.descKey}`)}
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  {mod.lessons.map((lesson) => {
                    const done = completedLessonIds.includes(lesson.id);
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => void openLesson(lesson.id, 0)}
                        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition ${
                          done
                            ? isDark
                              ? 'border-emerald-400/25 bg-emerald-500/10 hover:bg-emerald-500/18'
                              : 'border-emerald-600/25 bg-emerald-50/70 hover:bg-emerald-50'
                            : isDark
                              ? 'border-white/6 bg-white/[0.03] hover:border-sky-400/40 hover:bg-white/[0.08]'
                              : 'border-slate-900/8 bg-white hover:border-sky-500/40 hover:bg-sky-50/40'
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        ) : (
                          <Circle className="h-4 w-4 shrink-0 opacity-35" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-semibold">
                            {t(`tutorial:${lesson.titleKey}`)}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[10px] opacity-55">
                            <span className="inline-flex items-center gap-0.5">
                              <Clock className="h-2.5 w-2.5" />
                              {t('tutorial:progress.minutes', {
                                min: lesson.estimatedMinutes,
                              })}
                            </span>
                            {lesson.linkedFormulaId && (
                              <span className="inline-flex items-center gap-0.5 text-violet-400">
                                <FlaskConical className="h-2.5 w-2.5" />
                              </span>
                            )}
                          </div>
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-40" />
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </aside>
  );
}
