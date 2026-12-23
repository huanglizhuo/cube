import { Undo2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../../store/useAppStore';

export function UndoToast() {
  const { t } = useTranslation('common');
  const toast = useAppStore((s) => s.undoToast);
  const theme = useAppStore((s) => s.theme);
  const mode = useAppStore((s) => s.mode);
  const setupPhase = useAppStore((s) => s.setupPhase);
  const replayActive = useAppStore((s) => s.replayActive);
  const narrowScreen = useAppStore((s) => s.narrowScreen);
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const triggerToastUndo = useAppStore((s) => s.triggerToastUndo);
  const dismissUndoToast = useAppStore((s) => s.dismissUndoToast);

  if (!toast) return null;

  const isDark = theme === 'dark';
  const bottomClass =
    narrowScreen && activeDrawer !== 'none'
      ? 'bottom-[calc(46dvh+0.75rem)]'
      : (mode === 'free' && setupPhase !== 'idle') || replayActive
        ? 'bottom-[calc(10rem+env(safe-area-inset-bottom))] md:bottom-40'
        : 'bottom-[calc(7.3rem+env(safe-area-inset-bottom))] md:bottom-24';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed ${bottomClass} left-1/2 z-40 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-full border px-4 py-2 text-xs font-medium shadow-2xl backdrop-blur-xl transition-all animate-toast-in ${
        isDark
          ? 'border-white/15 bg-slate-900/90 text-slate-100'
          : 'border-slate-900/12 bg-white/92 text-slate-900'
      }`}
    >
      <span className="whitespace-nowrap">{t(toast.messageKey, toast.messageParams)}</span>
      {toast.canUndo && (
        <button
          type="button"
          onClick={triggerToastUndo}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
            isDark
              ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/40'
              : 'bg-sky-600/15 text-sky-700 hover:bg-sky-600/25'
          }`}
        >
          <Undo2 className="h-3 w-3" />
          {t('toast.undo')}
        </button>
      )}
      <button
        type="button"
        onClick={dismissUndoToast}
        aria-label={t('toast.dismiss')}
        className={`cursor-pointer rounded-full p-0.5 transition ${
          isDark ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-slate-900/10 hover:text-slate-900'
        }`}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
