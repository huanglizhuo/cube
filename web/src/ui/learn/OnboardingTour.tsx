import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  FlaskConical,
  Layers,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../../store/useAppStore';

function SchlegelAnalogySvg({ progress, isDark }: { progress: number; isDark: boolean }) {
  // progress: 0 = 3D perspective cube, 1 = 2D Schlegel diagram (center + 4 squashed faces + dashed outer back face)
  const t = Math.max(0, Math.min(1, progress));
  const lerp = (a: number, b: number) => a + (b - a) * t;

  // Front face (inner square in Schlegel, tilted front face in 3D)
  const f = {
    tl: [lerp(88, 102), lerp(60, 56)],
    tr: [lerp(172, 178), lerp(52, 56)],
    br: [lerp(172, 178), lerp(136, 132)],
    bl: [lerp(88, 102), lerp(144, 132)],
  };

  // Back face (offset cube back in 3D, large outer square in Schlegel)
  const b = {
    tl: [lerp(122, 54), lerp(34, 14)],
    tr: [lerp(202, 226), lerp(28, 14)],
    br: [lerp(202, 226), lerp(108, 174)],
    bl: [lerp(122, 54), lerp(116, 174)],
  };

  const pts = (...corners: number[][]) => corners.map((c) => `${c[0].toFixed(1)},${c[1].toFixed(1)}`).join(' ');
  const stroke = isDark ? 'rgba(226,232,240,0.65)' : 'rgba(15,23,42,0.55)';
  const backOpacity = lerp(0.18, 0.35);

  return (
    <svg viewBox="0 0 280 188" className="h-40 w-full">
      {/* Hidden 6th back face outline (dashed) */}
      <polygon
        points={pts(b.tl, b.tr, b.br, b.bl)}
        fill="none"
        stroke={isDark ? '#a78bfa' : '#7c3aed'}
        strokeWidth="2"
        strokeDasharray="6 4"
        opacity={lerp(0.55, 0.95)}
      />

      {/* Side faces (top, right, bottom, left) */}
      <polygon
        points={pts(b.tl, b.tr, f.tr, f.tl)}
        fill="#38bdf8"
        fillOpacity={lerp(0.28, 0.42)}
        stroke={stroke}
        strokeWidth="1.4"
      />
      <polygon
        points={pts(f.tr, b.tr, b.br, f.br)}
        fill="#f59e0b"
        fillOpacity={lerp(0.45, 0.48)}
        stroke={stroke}
        strokeWidth="1.4"
      />
      <polygon
        points={pts(f.bl, f.br, b.br, b.bl)}
        fill="#34d399"
        fillOpacity={lerp(0.18, 0.38)}
        stroke={stroke}
        strokeWidth="1.4"
      />
      <polygon
        points={pts(b.tl, f.tl, f.bl, b.bl)}
        fill="#fb7185"
        fillOpacity={backOpacity}
        stroke={stroke}
        strokeWidth="1.4"
      />

      {/* Front / center face */}
      <polygon
        points={pts(f.tl, f.tr, f.br, f.bl)}
        fill={isDark ? '#0ea5e9' : '#0284c7'}
        fillOpacity={0.78}
        stroke={isDark ? '#f8fafc' : '#0f172a'}
        strokeWidth="2"
      />

      {/* Inner 3x3 grid hint on center face */}
      {[1 / 3, 2 / 3].map((k) => {
        const lx1 = lerp(f.tl[0], f.bl[0]);
        const ly1 = lerp(f.tl[1], f.bl[1]);
        void lx1;
        void ly1;
        const topX = f.tl[0] + (f.tr[0] - f.tl[0]) * k;
        const topY = f.tl[1] + (f.tr[1] - f.tl[1]) * k;
        const botX = f.bl[0] + (f.br[0] - f.bl[0]) * k;
        const botY = f.bl[1] + (f.br[1] - f.bl[1]) * k;

        const leftX = f.tl[0] + (f.bl[0] - f.tl[0]) * k;
        const leftY = f.tl[1] + (f.bl[1] - f.tl[1]) * k;
        const rightX = f.tr[0] + (f.br[0] - f.tr[0]) * k;
        const rightY = f.tr[1] + (f.br[1] - f.tr[1]) * k;

        return (
          <g key={k} stroke="rgba(255,255,255,0.48)" strokeWidth="1">
            <line x1={topX} y1={topY} x2={botX} y2={botY} />
            <line x1={leftX} y1={leftY} x2={rightX} y2={rightY} />
          </g>
        );
      })}
    </svg>
  );
}

export function OnboardingTour() {
  const { t } = useTranslation(['tutorial', 'common']);

  const tourOpen = useAppStore((s) => s.tourOpen);
  const tourStep = useAppStore((s) => s.tourStep);
  const tourDidRotateCenter = useAppStore((s) => s.tourDidRotateCenter);
  const tourDidTwist = useAppStore((s) => s.tourDidTwist);
  const tourDidUndo = useAppStore((s) => s.tourDidUndo);
  const theme = useAppStore((s) => s.theme);

  const setTourStep = useAppStore((s) => s.setTourStep);
  const completeTour = useAppStore((s) => s.completeTour);
  const skipTour = useAppStore((s) => s.skipTour);
  const setMode = useAppStore((s) => s.setMode);

  const [schlegel, setSchlegel] = useState(0.75);

  if (!tourOpen) return null;

  const isDark = theme === 'dark';
  const step4Complete = tourDidTwist && tourDidUndo;

  const handleFinishTo = (target: 'learn' | 'formulas' | 'free') => {
    completeTour();
    setMode(target);
  };

  return (
    <div
      role="dialog"
      aria-label={t('tutorial:startTour')}
      className={`fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-1/2 z-40 max-h-[calc(100dvh-6rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-[calc(100vw-1.5rem)] max-w-[360px] -translate-x-1/2 overflow-y-auto overscroll-contain rounded-3xl border p-4 shadow-2xl backdrop-blur-2xl animate-toast-in md:bottom-20 md:left-auto md:right-4 md:w-[min(360px,calc(100vw-2rem))] md:translate-x-0 ${
        isDark
          ? 'border-sky-400/25 bg-slate-900/92 text-slate-100'
          : 'border-sky-600/25 bg-white/95 text-slate-900'
      }`}
    >
      {/* Top row: Step badge + progress dots + Skip */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-400">
            {t('tutorial:tour.stepOf', { current: tourStep, total: 4 })}
          </span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setTourStep(s)}
                aria-label={t('tutorial:tour.stepOf', { current: s, total: 4 })}
                className={`h-1.5 cursor-pointer rounded-full transition-all ${
                  s === tourStep
                    ? 'w-5 bg-sky-400'
                    : s < tourStep
                      ? 'w-2 bg-emerald-400'
                      : isDark
                        ? 'w-2 bg-white/20'
                        : 'w-2 bg-slate-900/20'
                }`}
              />
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={skipTour}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-medium opacity-60 transition hover:opacity-100"
        >
          <span>{t('tutorial:tour.skip')}</span>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Step 1: 3D -> 2D Schlegel Interactive Slider */}
      {tourStep === 1 && (
        <div className="space-y-3">
          <div className="space-y-1">
            <h3 className="flex items-center gap-1.5 text-sm font-bold">
              <Layers className="h-4 w-4 text-sky-400" />
              {t('tutorial:tour.step1.title')}
            </h3>
            <p className="text-xs leading-relaxed opacity-75">
              {t('tutorial:tour.step1.desc')}
            </p>
          </div>

          <div
            className={`rounded-2xl border px-2 py-1 ${
              isDark ? 'border-white/10 bg-black/30' : 'border-slate-900/10 bg-slate-50'
            }`}
          >
            <SchlegelAnalogySvg progress={schlegel} isDark={isDark} />
            <div className="flex items-center justify-center gap-1.5 pb-1 text-[10px] font-medium text-violet-400">
              <span className="inline-block h-2 w-3 rounded-[2px] border border-dashed border-violet-400" />
              {t('tutorial:tour.step1.backFaceLabel')}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-semibold opacity-70">
              <span>{t('tutorial:tour.step1.slider3d')}</span>
              <span className="tabular-nums">{Math.round(schlegel * 100)}%</span>
              <span>{t('tutorial:tour.step1.slider2d')}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={schlegel}
              onChange={(e) => setSchlegel(parseFloat(e.target.value))}
              className="w-full cursor-pointer accent-sky-500"
            />
          </div>
        </div>
      )}

      {/* Step 2: 4D -> 3D Projection Analogy */}
      {tourStep === 2 && (
        <div className="space-y-3">
          <div className="space-y-1">
            <h3 className="flex items-center gap-1.5 text-sm font-bold">
              <Sparkles className="h-4 w-4 text-sky-400" />
              {t('tutorial:tour.step2.title')}
            </h3>
            <p className="text-xs leading-relaxed opacity-75">
              {t('tutorial:tour.step2.desc')}
            </p>
          </div>

          <div
            className={`space-y-2 rounded-2xl border p-3 text-xs ${
              isDark ? 'border-white/10 bg-black/25' : 'border-slate-900/10 bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-sm bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
              <span className="font-semibold">{t('tutorial:tour.step2.centerLegend')}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-sm bg-sky-500/55 ring-1 ring-white/30" />
              <span>{t('tutorial:tour.step2.outerLegend')}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-sm border-2 border-dashed border-violet-400" />
              <span className="text-violet-400">{t('tutorial:tour.step2.hiddenLegend')}</span>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Pull Hidden 8th Cell to Center */}
      {tourStep === 3 && (
        <div className="space-y-3">
          <div className="space-y-1">
            <h3 className="flex items-center gap-1.5 text-sm font-bold">
              <Compass className="h-4 w-4 text-sky-400" />
              {t('tutorial:tour.step3.title')}
            </h3>
            <p className="text-xs leading-relaxed opacity-75">
              {t('tutorial:tour.step3.desc')}
            </p>
          </div>

          <div
            className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold ${
              tourDidRotateCenter
                ? isDark
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-emerald-600/35 bg-emerald-50 text-emerald-700'
                : isDark
                  ? 'border-amber-400/40 bg-amber-500/12 text-amber-200'
                  : 'border-amber-600/35 bg-amber-50 text-amber-800'
            }`}
          >
            {tourDidRotateCenter ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
            ) : (
              <span className={`h-3.5 w-3.5 shrink-0 animate-pulse rounded-sm border-2 border-dashed ${isDark ? 'border-amber-300' : 'border-amber-600'}`} />
            )}
            <span>
              {tourDidRotateCenter
                ? t('tutorial:tour.step3.done')
                : t('tutorial:tour.step3.waiting')}
            </span>
          </div>
        </div>
      )}

      {/* Step 4: First Twist & Undo + Completion CTAs */}
      {tourStep === 4 && !step4Complete && (
        <div className="space-y-3">
          <div className="space-y-1">
            <h3 className="flex items-center gap-1.5 text-sm font-bold">
              <Undo2 className="h-4 w-4 text-sky-400" />
              {t('tutorial:tour.step4.title')}
            </h3>
            <p className="text-xs leading-relaxed opacity-75">
              {t('tutorial:tour.step4.desc')}
            </p>
          </div>

          <div className="space-y-1.5 text-xs">
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 font-semibold ${
                tourDidTwist
                  ? isDark
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-emerald-600/35 bg-emerald-50 text-emerald-700'
                  : isDark
                    ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                    : 'border-sky-600/35 bg-sky-50 text-sky-800'
              }`}
            >
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  tourDidTwist ? 'text-emerald-500' : 'opacity-35'
                }`}
              />
              <span>{t('tutorial:tour.step4.twistPrompt')}</span>
            </div>

            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 font-semibold ${
                tourDidUndo
                  ? isDark
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-emerald-600/35 bg-emerald-50 text-emerald-700'
                  : tourDidTwist
                    ? isDark
                      ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                      : 'border-amber-600/35 bg-amber-50 text-amber-800'
                    : isDark
                      ? 'border-white/10 bg-white/4 opacity-50'
                      : 'border-slate-900/10 bg-slate-100 opacity-50'
              }`}
            >
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  tourDidUndo ? 'text-emerald-500' : 'opacity-35'
                }`}
              />
              <span>{t('tutorial:tour.step4.undoPrompt')}</span>
            </div>
          </div>
        </div>
      )}

      {tourStep === 4 && step4Complete && (
        <div className="space-y-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold">{t('tutorial:tour.step4.completeTitle')}</h3>
              <p className="text-xs leading-relaxed opacity-75">
                {t('tutorial:tour.step4.completeDesc')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => handleFinishTo('learn')}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-xs font-bold text-white shadow transition hover:bg-emerald-400"
            >
              <BookOpen className="h-3.5 w-3.5" />
              {t('tutorial:tour.step4.ctaLearn')}
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleFinishTo('formulas')}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                  isDark
                    ? 'bg-violet-500/25 text-violet-300 hover:bg-violet-500/35'
                    : 'bg-violet-600/15 text-violet-700 hover:bg-violet-600/25'
                }`}
              >
                <FlaskConical className="h-3.5 w-3.5" />
                {t('tutorial:tour.step4.ctaFormulas')}
              </button>
              <button
                type="button"
                onClick={() => handleFinishTo('free')}
                className={`cursor-pointer rounded-xl py-2 text-xs font-bold transition ${
                  isDark
                    ? 'bg-white/10 text-slate-100 hover:bg-white/18'
                    : 'bg-slate-900/10 text-slate-800 hover:bg-slate-900/18'
                }`}
              >
                {t('tutorial:tour.step4.ctaFree')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Footer */}
      {!(tourStep === 4 && step4Complete) && (
        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={tourStep === 1}
            onClick={() => setTourStep(tourStep - 1)}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-35 ${
              isDark ? 'bg-white/8 hover:bg-white/15' : 'bg-slate-900/8 hover:bg-slate-900/14'
            }`}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            {t('tutorial:tour.back')}
          </button>

          {tourStep < 4 && (
            <button
              type="button"
              onClick={() => setTourStep(tourStep + 1)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-white shadow transition hover:bg-sky-400"
            >
              {t('tutorial:tour.next')}
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
