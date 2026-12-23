import { Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../../store/useAppStore';

export function PointerTooltip() {
  const { t } = useTranslation('common');
  const tooltip = useAppStore((s) => s.pointerTooltip);
  const theme = useAppStore((s) => s.theme);

  if (!tooltip) return null;

  const isDark = theme === 'dark';
  const clampedX =
    typeof window !== 'undefined' ? Math.max(16, Math.min(window.innerWidth - 220, tooltip.x + 14)) : tooltip.x + 14;
  const clampedY =
    typeof window !== 'undefined' ? Math.max(64, Math.min(window.innerHeight - 56, tooltip.y - 42)) : tooltip.y - 42;

  return (
    <div
      style={{ left: clampedX, top: clampedY }}
      className={`pointer-events-none fixed z-50 flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium shadow-xl backdrop-blur-md animate-toast-in ${
        isDark
          ? 'border-amber-400/30 bg-slate-900/92 text-amber-100'
          : 'border-amber-600/30 bg-white/95 text-amber-900'
      }`}
    >
      <Info className="h-3.5 w-3.5 shrink-0 text-amber-400" />
      <span>{t(tooltip.messageKey)}</span>
    </div>
  );
}
