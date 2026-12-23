import { Check, CircleDot, Undo2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getActivePuzzleDef, useAppStore } from '../../store/useAppStore';

export function SetupHelperBar() {
  const { t } = useTranslation('common');

  const mode = useAppStore((s) => s.mode);
  const theme = useAppStore((s) => s.theme);
  const setupPhase = useAppStore((s) => s.setupPhase);
  const setupMoves = useAppStore((s) => s.setupMoves);
  const faceColorHexes = useAppStore((s) => s.faceColorHexes);

  const lockSetupAndApply = useAppStore((s) => s.lockSetupAndApply);
  const undoSetupInverse = useAppStore((s) => s.undoSetupInverse);
  const cancelSetup = useAppStore((s) => s.cancelSetup);

  if (mode !== 'free' || setupPhase === 'idle') return null;

  const isDark = theme === 'dark';
  const isRecording = setupPhase === 'recording';
  const def = getActivePuzzleDef();
  const visibleDots = setupMoves.slice(-14);
  const overflowCount = Math.max(0, setupMoves.length - visibleDots.length);

  return (
    <div
      role="region"
      aria-label={isRecording ? t('setup.titleRecording') : t('setup.titleApplying')}
      className={`flex max-w-[calc(100vw-2rem)] flex-wrap items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs shadow-2xl backdrop-blur-xl transition-all ${
        isDark
          ? isRecording
            ? 'border-amber-400/35 bg-slate-900/88 text-slate-100'
            : 'border-emerald-400/35 bg-slate-900/88 text-slate-100'
          : isRecording
            ? 'border-amber-500/45 bg-white/92 text-slate-900'
            : 'border-emerald-600/40 bg-white/92 text-slate-900'
      }`}
    >
      {/* Phase badge */}
      <div
        className={`flex items-center gap-1.5 rounded-xl px-2 py-1 text-[11px] font-bold ${
          isRecording
            ? isDark
              ? 'bg-amber-500/20 text-amber-300'
              : 'bg-amber-500/15 text-amber-700'
            : isDark
              ? 'bg-emerald-500/20 text-emerald-300'
              : 'bg-emerald-600/15 text-emerald-700'
        }`}
      >
        <CircleDot className={`h-3.5 w-3.5 ${isRecording ? 'animate-pulse' : ''}`} />
        <span>{isRecording ? t('setup.titleRecording') : t('setup.titleApplying')}</span>
      </div>

      {/* Step count + compact color dots for recorded S moves */}
      <div className="flex items-center gap-1.5">
        <span className="tabular-nums text-[11px] font-semibold opacity-80">
          {setupMoves.length === 0
            ? t('setup.empty')
            : t('setup.steps', { count: setupMoves.length })}
        </span>
        {visibleDots.length > 0 && (
          <div className="flex items-center gap-1">
            {overflowCount > 0 && (
              <span className="text-[10px] font-semibold opacity-55">+{overflowCount}</span>
            )}
            {visibleDots.map((m, idx) => {
              const face = def && m.grip >= 0 && m.grip < def.nGrips ? def.grip2face[m.grip] : -1;
              const hex = face >= 0 ? (faceColorHexes[face] ?? '#94a3b8') : '#94a3b8';
              return (
                <span
                  key={`${m.grip}-${idx}`}
                  title={`G${m.grip} ${m.dir >= 0 ? '+' : '-'}`}
                  className="h-2.5 w-2.5 rounded-full border border-black/25 shadow-sm"
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>
        )}
      </div>

      <div className={`hidden h-4 w-px sm:block ${isDark ? 'bg-white/12' : 'bg-slate-900/12'}`} />

      {/* Phase action button */}
      {isRecording ? (
        <button
          type="button"
          disabled={setupMoves.length === 0}
          onClick={lockSetupAndApply}
          title={t('setup.hintRecording')}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
            isDark
              ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/40'
              : 'bg-sky-600 text-white hover:bg-sky-700'
          }`}
        >
          <Check className="h-3.5 w-3.5" />
          <span>{t('setup.lockAndApply')}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={undoSetupInverse}
          title={t('setup.hintApplying')}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold transition ${
            isDark
              ? 'bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/40'
              : 'bg-emerald-600 text-white hover:bg-emerald-700'
          }`}
        >
          <Undo2 className="h-3.5 w-3.5" />
          <span>{t('setup.undoInverse')}</span>
        </button>
      )}

      {/* Cancel */}
      <button
        type="button"
        onClick={cancelSetup}
        className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-medium transition ${
          isDark
            ? 'text-slate-400 hover:bg-white/10 hover:text-slate-100'
            : 'text-slate-600 hover:bg-slate-900/8 hover:text-slate-900'
        }`}
      >
        <X className="h-3.5 w-3.5" />
        <span>{t('setup.cancel')}</span>
      </button>
    </div>
  );
}
