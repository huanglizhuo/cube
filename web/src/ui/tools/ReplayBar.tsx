import { useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Pause,
  Play,
  PlayCircle,
  SkipBack,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore, type ReplaySpeed } from '../../store/useAppStore';

const SPEED_OPTIONS: readonly ReplaySpeed[] = [0.5, 1, 2];

export function ReplayBar() {
  const { t } = useTranslation('common');

  const theme = useAppStore((s) => s.theme);
  const replayActive = useAppStore((s) => s.replayActive);
  const replayMoves = useAppStore((s) => s.replayMoves);
  const replayStep = useAppStore((s) => s.replayStep);
  const replayPlaying = useAppStore((s) => s.replayPlaying);
  const replaySpeed = useAppStore((s) => s.replaySpeed);
  const replaySource = useAppStore((s) => s.replaySource);

  const setReplayStep = useAppStore((s) => s.setReplayStep);
  const stepReplay = useAppStore((s) => s.stepReplay);
  const toggleReplayPlaying = useAppStore((s) => s.toggleReplayPlaying);
  const setReplayPlaying = useAppStore((s) => s.setReplayPlaying);
  const setReplaySpeed = useAppStore((s) => s.setReplaySpeed);
  const takeOverFromReplay = useAppStore((s) => s.takeOverFromReplay);
  const exitReplay = useAppStore((s) => s.exitReplay);

  // Drive smooth timed playback inside ReplayBar while replayPlaying is true.
  useEffect(() => {
    if (!replayActive || !replayPlaying) return;
    const total = replayMoves.length;
    if (total === 0 || replayStep >= total) {
      setReplayPlaying(false);
      return;
    }
    const intervalMs = replaySpeed === 0.5 ? 720 : replaySpeed === 2 ? 200 : 380;
    const timer = window.setTimeout(() => {
      const cur = useAppStore.getState();
      if (!cur.replayActive || !cur.replayPlaying) return;
      if (cur.replayStep < cur.replayMoves.length) {
        cur.stepReplay(1);
      } else {
        cur.setReplayPlaying(false);
      }
    }, intervalMs);
    return () => window.clearTimeout(timer);
  }, [replayActive, replayPlaying, replayStep, replayMoves.length, replaySpeed, setReplayPlaying]);

  if (!replayActive) return null;

  const isDark = theme === 'dark';
  const total = replayMoves.length;

  const sourceLabel =
    replaySource === 'log'
      ? t('replay.sourceLog')
      : replaySource === 'solve'
        ? t('replay.sourceSolve')
        : t('replay.sourceShare');

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(replaySpeed);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setReplaySpeed(next);
  };

  const btnIconClass = isDark
    ? 'text-slate-200 hover:bg-white/12 disabled:text-slate-600'
    : 'text-slate-700 hover:bg-slate-900/10 disabled:text-slate-300';

  return (
    <div
      role="region"
      aria-label={sourceLabel}
      className={`fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-30 w-[calc(100vw-1.5rem)] max-w-[520px] -translate-x-1/2 rounded-3xl border px-3.5 py-2.5 shadow-2xl backdrop-blur-2xl sm:left-auto sm:right-4 sm:w-[min(520px,calc(100vw-212px))] sm:translate-x-0 md:bottom-4 md:px-4 md:py-3 lg:left-1/2 lg:right-auto lg:w-[min(520px,calc(100vw-2rem))] lg:-translate-x-1/2 ${
        isDark
          ? 'border-indigo-400/25 bg-slate-900/86 text-slate-100'
          : 'border-indigo-600/20 bg-white/90 text-slate-900'
      }`}
    >
      {/* Top row: Source badge + Step counter + Speed toggle + Exit */}
      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              isDark
                ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/35'
                : 'bg-indigo-600/12 text-indigo-700 ring-1 ring-indigo-500/25'
            }`}
          >
            <Film className="h-3 w-3" />
            <span>{sourceLabel}</span>
          </span>
          <span className="tabular-nums font-semibold opacity-85">
            {total === 0
              ? t('replay.emptyMoves')
              : t('replay.stepCounter', { current: replayStep, total })}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={cycleSpeed}
            title={t('replay.speedTooltip')}
            className={`cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-bold tabular-nums transition ${
              isDark
                ? 'bg-white/10 text-sky-300 hover:bg-white/16'
                : 'bg-slate-900/8 text-sky-700 hover:bg-slate-900/14'
            }`}
          >
            {replaySpeed}×
          </button>
          <button
            type="button"
            onClick={() => void exitReplay()}
            title={t('replay.exit')}
            aria-label={t('replay.exit')}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold transition ${
              isDark
                ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                : 'text-slate-600 hover:bg-slate-900/8 hover:text-slate-900'
            }`}
          >
            <X className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t('replay.exit')}</span>
          </button>
        </div>
      </div>

      {/* Middle row: Smooth Scrubber Slider */}
      <div className="mb-2.5 flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={Math.max(0, total)}
          step={1}
          value={replayStep}
          disabled={total === 0}
          onChange={(e) => {
            if (replayPlaying) setReplayPlaying(false);
            setReplayStep(Number(e.target.value));
          }}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-indigo-500/25 accent-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
        />
      </div>

      {/* Bottom row: Transport Controls + Take Over */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={replayStep === 0}
            onClick={() => {
              setReplayPlaying(false);
              setReplayStep(0);
            }}
            title={t('replay.toStart')}
            aria-label={t('replay.toStart')}
            className={`cursor-pointer rounded-xl p-1.5 transition disabled:cursor-not-allowed ${btnIconClass}`}
          >
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={replayStep === 0}
            onClick={() => {
              setReplayPlaying(false);
              stepReplay(-1);
            }}
            title={t('replay.prevStep')}
            aria-label={t('replay.prevStep')}
            className={`cursor-pointer rounded-xl p-1.5 transition disabled:cursor-not-allowed ${btnIconClass}`}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={total === 0}
            onClick={toggleReplayPlaying}
            title={replayPlaying ? t('replay.pause') : t('replay.play')}
            aria-label={replayPlaying ? t('replay.pause') : t('replay.play')}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white shadow-md transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {replayPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>{t('replay.pause')}</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>{t('replay.play')}</span>
              </>
            )}
          </button>
          <button
            type="button"
            disabled={replayStep >= total}
            onClick={() => {
              setReplayPlaying(false);
              stepReplay(1);
            }}
            title={t('replay.nextStep')}
            aria-label={t('replay.nextStep')}
            className={`cursor-pointer rounded-xl p-1.5 transition disabled:cursor-not-allowed ${btnIconClass}`}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => void takeOverFromReplay()}
          title={t('replay.takeOverTooltip')}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-md shadow-emerald-500/20 transition hover:bg-emerald-400"
        >
          <PlayCircle className="h-3.5 w-3.5" />
          <span>{t('replay.takeOver')}</span>
        </button>
      </div>
    </div>
  );
}
