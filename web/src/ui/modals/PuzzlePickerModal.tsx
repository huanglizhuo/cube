import { CheckCircle2, Clock, Sparkles, Trophy, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { groupCatalogByFamily } from '../../data/puzzleCatalog';
import { formatTimeMs, isPuzzleRecordInProgress, useAppStore } from '../../store/useAppStore';
import { getPuzzleDisplayName } from '../helpers';

export function PuzzlePickerModal() {
  const { t } = useTranslation(['common', 'puzzle']);
  const open = useAppStore((s) => s.pickerOpen);
  const catalog = useAppStore((s) => s.catalog);
  const activePuzzleFile = useAppStore((s) => s.activePuzzleFile);
  const savedRecords = useAppStore((s) => s.savedRecords);
  const bestRecords = useAppStore((s) => s.bestRecords);
  const theme = useAppStore((s) => s.theme);

  const setPickerOpen = useAppStore((s) => s.setPickerOpen);
  const loadPuzzle = useAppStore((s) => s.loadPuzzle);

  if (!open) return null;

  const isDark = theme === 'dark';
  const groups = groupCatalogByFamily(catalog);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm animate-fade-in"
      onClick={() => setPickerOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[84vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border shadow-2xl backdrop-blur-2xl ${
          isDark
            ? 'border-white/12 bg-slate-900/95 text-slate-100'
            : 'border-slate-900/12 bg-white/95 text-slate-900'
        }`}
      >
        {/* Header */}
        <div className={`flex items-start justify-between border-b px-6 py-4 ${isDark ? 'border-white/10' : 'border-slate-900/10'}`}>
          <div>
            <h2 className="text-lg font-bold tracking-tight">{t('puzzle:picker.title')}</h2>
            <p className="mt-0.5 text-xs opacity-65">{t('puzzle:picker.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={() => setPickerOpen(false)}
            aria-label={t('common:nav.close')}
            className={`cursor-pointer rounded-xl p-1.5 transition ${
              isDark ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-slate-900/8'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Grouped Grid */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {groups.map(({ family, items }) => (
            <section key={family}>
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider opacity-60">
                {t(`puzzle:families.${family}`)}
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => {
                  const isActive = item.file === activePuzzleFile;
                  const saved = savedRecords[item.file];
                  const best = bestRecords[item.file];
                  const inProgress = isPuzzleRecordInProgress(saved);
                  const displayName = getPuzzleDisplayName(t, item.file, item.name);

                  return (
                    <button
                      key={item.file}
                      type="button"
                      onClick={() => void loadPuzzle(item.file)}
                      className={`group relative flex cursor-pointer flex-col items-start rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5 ${
                        isActive
                          ? isDark
                            ? 'border-sky-400/60 bg-sky-500/15 shadow-lg shadow-sky-900/30'
                            : 'border-sky-500 bg-sky-50 shadow-md'
                          : isDark
                            ? 'border-white/10 bg-white/[0.04] hover:border-white/20 hover:bg-white/[0.08]'
                            : 'border-slate-900/10 bg-slate-50/70 hover:border-slate-900/20 hover:bg-white'
                      }`}
                    >
                      <div className="mb-1.5 flex w-full items-center justify-between gap-2">
                        <span className="font-mono text-[10px] opacity-55">{item.schlafli}</span>
                        <div className="flex items-center gap-1">
                          {item.badgeKey === 'starter2x4' && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                              <Sparkles className="h-2.5 w-2.5" />
                              {t('puzzle:badges.starter2x4')}
                            </span>
                          )}
                          {item.badgeKey === 'classic3x4' && (
                            <span className="rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-400">
                              {t('puzzle:badges.classic3x4')}
                            </span>
                          )}
                          {item.badgeKey === 'heavy' && (
                            <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">
                              {t('puzzle:badges.heavy')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-sm font-bold leading-snug">{displayName}</div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] opacity-65">
                        <span>{t('puzzle:picker.faces', { count: item.faces })}</span>
                        <span>{t('puzzle:picker.cubies', { count: item.cubies })}</span>
                      </div>

                      {/* Status & Best Records */}
                      <div className="mt-2.5 flex w-full flex-wrap items-center justify-between gap-1.5 text-[10px]">
                        <div className="flex items-center gap-1.5">
                          {isActive && (
                            <span className="rounded-md bg-sky-500/25 px-1.5 py-0.5 font-semibold text-sky-300">
                              {t('puzzle:picker.active')}
                            </span>
                          )}
                          {inProgress && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/20 px-1.5 py-0.5 font-semibold text-amber-400">
                              <Clock className="h-2.5 w-2.5" />
                              {t('common:hud.inProgress')}
                            </span>
                          )}
                          {best && best.solvedCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500/20 px-1.5 py-0.5 font-semibold text-emerald-400">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              {t('puzzle:picker.solvedCount', { count: best.solvedCount })}
                            </span>
                          )}
                        </div>

                        {best?.bestTimeMs != null && (
                          <span className="inline-flex items-center gap-1 tabular-nums opacity-75">
                            <Trophy className="h-2.5 w-2.5 text-amber-400" />
                            {formatTimeMs(best.bestTimeMs)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
