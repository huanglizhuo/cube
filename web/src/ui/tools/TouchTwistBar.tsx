import { RotateCcw, RotateCw, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../../store/useAppStore';
import { getColorLabel } from '../helpers';

/**
 * Floating two-step touch twist confirmation pill.
 * Appears when a user taps a twistable sticker with a finger so they can
 * accurately pick CCW (-1), CW (+1), or cancel without accidental misclicks.
 */
export function TouchTwistBar() {
  const { t } = useTranslation(['common', 'puzzle']);

  const target = useAppStore((s) => s.selectedTouchTarget);
  const theme = useAppStore((s) => s.theme);
  const faceColorHexes = useAppStore((s) => s.faceColorHexes);
  const nFaces = useAppStore((s) => s.nFaces);
  const showSymbols = useAppStore((s) => s.showSymbols);
  const replayActive = useAppStore((s) => s.replayActive);
  const narrowScreen = useAppStore((s) => s.narrowScreen);
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const mobileSheetExpanded = useAppStore((s) => s.mobileSheetExpanded);
  const cellNavCollapsed = useAppStore((s) => s.cellNavCollapsed);

  const commitTouchTwist = useAppStore((s) => s.commitTouchTwist);
  const clearTouchSelection = useAppStore((s) => s.clearTouchSelection);

  if (!target || replayActive) return null;
  // Hide if mobile sheet is expanded to full height (84dvh) so it doesn't crowd top bar.
  if (narrowScreen && activeDrawer !== 'none' && mobileSheetExpanded) return null;

  const isDark = theme === 'dark';
  const colorHex = faceColorHexes[target.face] ?? '#94a3b8';
  const colorLabel = getColorLabel(t, nFaces, target.face);

  // Position cleanly above whichever bottom chrome is visible.
  let positionClass = 'bottom-20';
  if (narrowScreen) {
    if (activeDrawer !== 'none') {
      positionClass = 'bottom-[calc(46dvh+0.75rem)]';
    } else if (!cellNavCollapsed) {
      positionClass = 'bottom-[calc(7.3rem+env(safe-area-inset-bottom))]';
    } else {
      positionClass = 'bottom-[calc(6.5rem+env(safe-area-inset-bottom))]';
    }
  }

  return (
    <div
      role="toolbar"
      aria-label={t('common:touch.selectedCell', { color: colorLabel })}
      className={`fixed left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border p-1.5 shadow-2xl backdrop-blur-xl animate-toast-in ${positionClass} ${
        isDark
          ? 'border-sky-400/35 bg-slate-900/90 text-slate-100'
          : 'border-sky-600/30 bg-white/94 text-slate-900'
      }`}
    >
      {/* Selected cell color badge */}
      <div
        title={colorLabel}
        className="ml-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-black/20 shadow-inner"
        style={{ backgroundColor: colorHex }}
      >
        {showSymbols && (
          <span className="text-[10px] font-black text-slate-950/80 drop-shadow-[0_1px_1px_rgba(255,255,255,0.85)]">
            {target.face + 1}
          </span>
        )}
      </div>

      <div className={`mx-0.5 h-5 w-px ${isDark ? 'bg-white/12' : 'bg-slate-900/12'}`} />

      {/* CCW (-1) */}
      <button
        type="button"
        onClick={() => commitTouchTwist(-1)}
        className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-bold transition active:scale-95 ${
          isDark
            ? 'bg-white/10 text-slate-100 hover:bg-sky-500/30 active:bg-sky-500/40'
            : 'bg-slate-900/6 text-slate-900 hover:bg-sky-600/15 active:bg-sky-600/25'
        }`}
      >
        <RotateCcw className="h-3.5 w-3.5 text-sky-400" />
        <span>{t('common:touch.twistCCW')}</span>
      </button>

      {/* CW (+1) */}
      <button
        type="button"
        onClick={() => commitTouchTwist(1)}
        className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-sky-500 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-sky-500/25 transition hover:bg-sky-400 active:scale-95 active:bg-sky-600"
      >
        <RotateCw className="h-3.5 w-3.5" />
        <span>{t('common:touch.twistCW')}</span>
      </button>

      {/* Cancel */}
      <button
        type="button"
        onClick={clearTouchSelection}
        aria-label={t('common:touch.cancel')}
        title={t('common:touch.cancel')}
        className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition active:scale-95 ${
          isDark
            ? 'text-slate-400 hover:bg-white/12 hover:text-white'
            : 'text-slate-500 hover:bg-slate-900/10 hover:text-slate-900'
        }`}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
