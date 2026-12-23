import { useRef } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../../store/useAppStore';

/**
 * Mobile-only (< 768px) top drag handle & Half (46dvh) ↔ Full (84dvh) expand toggle
 * rendered at the top of bottom-sheet drawers.
 */
export function SheetHandle() {
  const { t } = useTranslation('common');
  const theme = useAppStore((s) => s.theme);
  const expanded = useAppStore((s) => s.mobileSheetExpanded);
  const setExpanded = useAppStore((s) => s.setMobileSheetExpanded);
  const closeDrawer = useAppStore((s) => s.closeDrawer);

  const startYRef = useRef<number | null>(null);
  const isDark = theme === 'dark';

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Do not capture pointers originating on the expand/collapse button so click events fire reliably.
    if ((e.target as HTMLElement | null)?.closest('button')) {
      return;
    }
    startYRef.current = e.clientY;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events.
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const dy = e.clientY - startYRef.current;
    startYRef.current = null;
    if (dy < -36) {
      setExpanded(true);
    } else if (dy > 72 && !expanded) {
      closeDrawer();
    } else if (dy > 36 && expanded) {
      setExpanded(false);
    }
  };

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        startYRef.current = null;
      }}
      className="flex shrink-0 touch-none flex-col items-center justify-center px-4 pb-1 pt-2 md:hidden"
    >
      <div
        className={`h-1 w-10 rounded-full ${
          isDark ? 'bg-white/25' : 'bg-slate-900/20'
        }`}
      />
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-label={expanded ? t('sheet.collapse') : t('sheet.expand')}
        className={`mt-1 inline-flex cursor-pointer items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold transition active:scale-95 ${
          isDark
            ? 'text-slate-400 hover:bg-white/8 hover:text-slate-200'
            : 'text-slate-500 hover:bg-slate-900/6 hover:text-slate-800'
        }`}
      >
        {expanded ? (
          <>
            <ChevronDown className="h-3 w-3" />
            <span>{t('sheet.collapse')}</span>
          </>
        ) : (
          <>
            <ChevronUp className="h-3 w-3" />
            <span>{t('sheet.expand')}</span>
          </>
        )}
      </button>
    </div>
  );
}
