import { Share2, Shuffle, Sparkles, Trophy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatTimeMs, useAppStore } from '../../store/useAppStore';
import { getPuzzleDisplayName } from '../helpers';

export function ResultModal() {
  const { t } = useTranslation(['common', 'puzzle']);
  const result = useAppStore((s) => s.resultSummary);
  const catalog = useAppStore((s) => s.catalog);
  const theme = useAppStore((s) => s.theme);
  const scramble = useAppStore((s) => s.scramble);
  const setPickerOpen = useAppStore((s) => s.setPickerOpen);
  const setShareModalOpen = useAppStore((s) => s.setShareModalOpen);
  const dismissResultModal = useAppStore((s) => s.dismissResultModal);

  if (!result) return null;

  const isDark = theme === 'dark';
  const entry = catalog.find((c) => c.file === result.puzzleFile);
  const puzzleName = getPuzzleDisplayName(t, result.puzzleFile, entry?.name);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-fade-in"
      onClick={dismissResultModal}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-3xl border p-6 text-center shadow-2xl backdrop-blur-2xl ${
          isDark
            ? 'border-emerald-400/30 bg-slate-900/95 text-slate-100'
            : 'border-emerald-600/25 bg-white/95 text-slate-900'
        }`}
      >
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-500 text-white shadow-lg shadow-emerald-500/25">
          <Trophy className="h-7 w-7" />
        </div>

        <h2 className="text-xl font-bold tracking-tight">{t('common:result.title')}</h2>
        <p className="mt-1 text-xs opacity-70">
          {t('common:result.subtitle', { puzzle: puzzleName })}
        </p>

        {(result.isNewBestTime || result.isNewBestMoves) && (
          <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-400">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t('common:result.newBest')}</span>
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className={`rounded-2xl border p-3 ${isDark ? 'border-white/10 bg-white/5' : 'border-slate-900/8 bg-slate-50'}`}>
            <div className="text-[11px] opacity-60">{t('common:result.time')}</div>
            <div className="mt-0.5 text-lg font-extrabold tabular-nums">
              {formatTimeMs(result.elapsedMs)}
            </div>
            {result.isNewBestTime && (
              <div className="mt-0.5 text-[10px] font-semibold text-amber-400">
                {t('common:result.newBestTime')}
              </div>
            )}
          </div>
          <div className={`rounded-2xl border p-3 ${isDark ? 'border-white/10 bg-white/5' : 'border-slate-900/8 bg-slate-50'}`}>
            <div className="text-[11px] opacity-60">{t('common:result.moves')}</div>
            <div className="mt-0.5 text-lg font-extrabold tabular-nums">{result.moves}</div>
            {result.isNewBestMoves && (
              <div className="mt-0.5 text-[10px] font-semibold text-amber-400">
                {t('common:result.newBestMoves')}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => scramble('full')}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-500 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:brightness-110"
          >
            <Shuffle className="h-4 w-4" />
            {t('common:result.scrambleAgain')}
          </button>
          <button
            type="button"
            onClick={() => {
              dismissResultModal();
              setShareModalOpen(true);
            }}
            className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-semibold transition ${
              isDark
                ? 'border-indigo-400/35 bg-indigo-500/18 text-indigo-100 hover:bg-indigo-500/28'
                : 'border-indigo-500/30 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
            }`}
          >
            <Share2 className="h-3.5 w-3.5" />
            {t('common:result.shareReplay')}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                dismissResultModal();
                setPickerOpen(true);
              }}
              className={`cursor-pointer rounded-xl border py-2 text-xs font-semibold transition ${
                isDark ? 'border-white/12 hover:bg-white/10' : 'border-slate-900/12 hover:bg-slate-900/6'
              }`}
            >
              {t('common:result.switchPuzzle')}
            </button>
            <button
              type="button"
              onClick={dismissResultModal}
              className={`cursor-pointer rounded-xl border py-2 text-xs font-semibold transition ${
                isDark ? 'border-white/12 hover:bg-white/10' : 'border-slate-900/12 hover:bg-slate-900/6'
              }`}
            >
              {t('common:result.close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
