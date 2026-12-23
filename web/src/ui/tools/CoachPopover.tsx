import {
  CheckCircle2,
  Crosshair,
  FlaskConical,
  Lightbulb,
  Play,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  DRAWER_OFFSET_PX,
  useAppStore,
} from '../../store/useAppStore';
import { getColorLabel } from '../helpers';

export function CoachPopover() {
  const { t } = useTranslation(['common', 'puzzle']);

  const mode = useAppStore((s) => s.mode);
  const theme = useAppStore((s) => s.theme);
  const narrowScreen = useAppStore((s) => s.narrowScreen);
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const coachOpen = useAppStore((s) => s.coachOpen);
  const coachHint = useAppStore((s) => s.coachHint);
  const faceColorHexes = useAppStore((s) => s.faceColorHexes);
  const nFaces = useAppStore((s) => s.nFaces);
  const showSymbols = useAppStore((s) => s.showSymbols);

  const setCoachOpen = useAppStore((s) => s.setCoachOpen);
  const focusCoachTarget = useAppStore((s) => s.focusCoachTarget);
  const previewCoachSuggestedMove = useAppStore((s) => s.previewCoachSuggestedMove);
  const applyCoachSuggestedMove = useAppStore((s) => s.applyCoachSuggestedMove);
  const openCoachRecommendedFormula = useAppStore((s) => s.openCoachRecommendedFormula);

  if (mode !== 'free' || !coachOpen || !coachHint) return null;

  const isDark = theme === 'dark';

  const stageLabel =
    coachHint.stage === 'solved'
      ? t('common:coach.stageSolved')
      : coachHint.stage === 'edges_2c'
        ? t('common:coach.stageEdges2c')
        : coachHint.stage === 'corners_3c'
          ? t('common:coach.stageCorners3c')
          : coachHint.stage === 'hyper_4c'
            ? t('common:coach.stageHyper4c')
            : t('common:coach.stageGeneral');

  const pct =
    coachHint.stageTotalCount > 0
      ? Math.round((coachHint.stageSolvedCount / coachHint.stageTotalCount) * 100)
      : 0;

  const primaryCell = coachHint.targetCurrentCells[0];
  const cellLabel =
    primaryCell !== undefined ? getColorLabel(t, nFaces, primaryCell) : '';

  const isInHomeSlot =
    coachHint.targetColors.length > 0 &&
    coachHint.targetCurrentCells.length === coachHint.targetColors.length &&
    [...coachHint.targetColors].sort((a, b) => a - b).every(
      (v, i) => v === [...coachHint.targetCurrentCells].sort((a, b) => a - b)[i],
    );

  // Offset cleanly away from any open right drawer at desktop widths so nothing overlaps.
  const rightOffset =
    !narrowScreen && (activeDrawer === 'settings' || activeDrawer === 'macros')
      ? DRAWER_OFFSET_PX + 12
      : 12;

  return (
    <div
      role="dialog"
      aria-label={t('common:coach.title')}
      style={{ right: `${rightOffset}px` }}
      className={`fixed top-[calc(3.9rem+env(safe-area-inset-top))] z-30 max-h-[calc(50dvh-4.25rem)] w-[min(324px,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-3xl border p-4 shadow-2xl backdrop-blur-2xl transition-[right] duration-300 ease-out md:top-[68px] md:max-h-[calc(100dvh-6rem)] ${
        isDark
          ? 'border-amber-400/25 bg-slate-900/90 text-slate-100'
          : 'border-amber-500/35 bg-white/94 text-slate-900'
      }`}
    >
      {/* Header */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-xl ${
              isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-500/15 text-amber-600'
            }`}
          >
            <Lightbulb className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold">{t('common:coach.title')}</h3>
            <p className="text-[10px] opacity-60">{t('common:coach.subtitle')}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCoachOpen(false)}
          aria-label={t('common:coach.close')}
          className={`cursor-pointer rounded-xl p-1 transition ${
            isDark
              ? 'text-slate-400 hover:bg-white/10 hover:text-white'
              : 'text-slate-500 hover:bg-slate-900/8'
          }`}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {coachHint.isSolved ? (
        <div
          className={`rounded-2xl border p-3.5 text-center ${
            isDark
              ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200'
              : 'border-emerald-600/25 bg-emerald-50 text-emerald-800'
          }`}
        >
          <CheckCircle2 className="mx-auto mb-1.5 h-6 w-6 text-emerald-400" />
          <div className="text-xs font-bold">{t('common:coach.solvedTitle')}</div>
          <p className="mt-1 text-[11px] opacity-80">{t('common:coach.solvedDesc')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Stage & Progress Bar */}
          <div
            className={`rounded-2xl border p-3 ${
              isDark ? 'border-white/8 bg-white/[0.04]' : 'border-slate-900/8 bg-slate-900/[0.03]'
            }`}
          >
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="font-semibold">
                {t('common:coach.stageLabel')} ·{' '}
                <span className={isDark ? 'text-amber-300' : 'text-amber-700'}>
                  {stageLabel}
                </span>
              </span>
              <span className="tabular-nums font-medium opacity-75">
                {t('common:coach.stageProgress', {
                  solved: coachHint.stageSolvedCount,
                  total: coachHint.stageTotalCount,
                })}
              </span>
            </div>
            <div
              className={`h-1.5 overflow-hidden rounded-full ${
                isDark ? 'bg-white/10' : 'bg-slate-900/10'
              }`}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {/* Target Cubie */}
          {coachHint.targetCubieIdx !== null && (
            <div
              className={`space-y-2 rounded-2xl border p-3 ${
                isDark ? 'border-white/8 bg-white/[0.04]' : 'border-slate-900/8 bg-slate-900/[0.03]'
              }`}
            >
              <div className="text-[11px] font-semibold opacity-80">
                {t('common:coach.targetLabel')}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {coachHint.targetColors.map((col, idx) => (
                  <span
                    key={`${col}-${idx}`}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                      isDark ? 'border-white/12 bg-white/5' : 'border-slate-900/10 bg-white'
                    }`}
                  >
                    <span
                      className="flex h-3 w-3 items-center justify-center rounded-full border border-black/20"
                      style={{ backgroundColor: faceColorHexes[col] ?? '#ccc' }}
                    >
                      {showSymbols && (
                        <span className="text-[7px] font-black text-slate-950/80">{col + 1}</span>
                      )}
                    </span>
                    <span>{getColorLabel(t, nFaces, col)}</span>
                  </span>
                ))}
              </div>
              <p className="text-[11px] opacity-70">
                {isInHomeSlot
                  ? t('common:coach.targetInPlace')
                  : t('common:coach.targetCell', { cell: cellLabel })}
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={coachHint.targetCubieIdx === null}
                onClick={focusCoachTarget}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                  isDark
                    ? 'bg-sky-500/20 text-sky-200 hover:bg-sky-500/35'
                    : 'bg-sky-600/12 text-sky-700 hover:bg-sky-600/22'
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" />
                <span>{t('common:coach.focusTarget')}</span>
              </button>

              {coachHint.recommendedFormulaId && (
                <button
                  type="button"
                  onClick={openCoachRecommendedFormula}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-semibold transition ${
                    isDark
                      ? 'bg-indigo-500/22 text-indigo-200 hover:bg-indigo-500/35'
                      : 'bg-indigo-600/12 text-indigo-700 hover:bg-indigo-600/22'
                  }`}
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>{t('common:coach.openFormula')}</span>
                </button>
              )}
            </div>

            {coachHint.suggestedMove ? (
              <button
                type="button"
                onMouseEnter={() => previewCoachSuggestedMove(true)}
                onMouseLeave={() => previewCoachSuggestedMove(false)}
                onClick={applyCoachSuggestedMove}
                title={t('common:coach.hoverPreview')}
                className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  isDark
                    ? 'bg-amber-500/25 text-amber-200 hover:bg-amber-500/40'
                    : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                }`}
              >
                <Play className="h-3.5 w-3.5" />
                <span>
                  {coachHint.suggestedMoveGain > 0
                    ? t('common:coach.applySuggestionGain', {
                        gain: coachHint.suggestedMoveGain,
                      })
                    : t('common:coach.applySuggestion')}
                </span>
              </button>
            ) : (
              <p className="px-1 text-center text-[10px] leading-relaxed opacity-65">
                {t('common:coach.noSuggestion')}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
