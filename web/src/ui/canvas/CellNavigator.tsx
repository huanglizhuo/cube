import { ChevronDown, ChevronUp, Compass, Eye, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../../store/useAppStore';
import { getColorLabel } from '../helpers';

export function CellNavigator() {
  const { t } = useTranslation(['common', 'puzzle']);
  const cellStates = useAppStore((s) => s.cellStates);
  const nFaces = useAppStore((s) => s.nFaces);
  const theme = useAppStore((s) => s.theme);
  const showSymbols = useAppStore((s) => s.showSymbols);
  const tourOpen = useAppStore((s) => s.tourOpen);
  const tourStep = useAppStore((s) => s.tourStep);
  const tourDidRotateCenter = useAppStore((s) => s.tourDidRotateCenter);
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const replayActive = useAppStore((s) => s.replayActive);
  const cellNavCollapsed = useAppStore((s) => s.cellNavCollapsed);

  const rotateFaceToCenter = useAppStore((s) => s.rotateFaceToCenter);
  const bringOuterCellToCenter = useAppStore((s) => s.bringOuterCellToCenter);
  const resetView = useAppStore((s) => s.resetView);
  const showUndoToast = useAppStore((s) => s.showUndoToast);
  const notifyTourCellClicked = useAppStore((s) => s.notifyTourCellClicked);
  const setCellNavCollapsed = useAppStore((s) => s.setCellNavCollapsed);

  const isDark = theme === 'dark';
  const isCompact = nFaces > 16;
  const spotlightOuter = tourOpen && tourStep === 3 && !tourDidRotateCenter;
  const hideOnMobile = activeDrawer !== 'none' || replayActive;

  const handleSelectCell = (faceIndex: number, isCulled: boolean) => {
    rotateFaceToCenter(faceIndex);
    if (isCulled || spotlightOuter) {
      notifyTourCellClicked();
    }
    const colorName = getColorLabel(t, nFaces, faceIndex);
    showUndoToast({
      messageKey: 'toast.centerCell',
      messageParams: { color: colorName },
      canUndo: false,
    });
  };

  const panelClass = isDark
    ? 'border-white/10 bg-slate-900/65 text-slate-100'
    : 'border-slate-900/12 bg-white/75 text-slate-900';

  return (
    <>
      {/* Mobile (< 768px): Compact single-row collapsible pill strip above ActionDock */}
      {!hideOnMobile && (
        <div
          className={`fixed bottom-[calc(4.1rem+env(safe-area-inset-bottom))] left-1/2 z-20 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1 rounded-full border p-1 shadow-xl backdrop-blur-xl md:hidden ${panelClass}`}
        >
          {cellNavCollapsed ? (
            <button
              type="button"
              onClick={() => setCellNavCollapsed(false)}
              aria-label={t('common:cellNav.expand')}
              className="flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition active:scale-95"
            >
              <Compass className="h-3.5 w-3.5 text-sky-400" />
              <span>{t('common:cellNav.title')}</span>
              <ChevronUp className="h-3.5 w-3.5 opacity-65" />
            </button>
          ) : (
            <>
              {isCompact ? (
                <button
                  type="button"
                  onClick={bringOuterCellToCenter}
                  className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 ${
                    isDark ? 'bg-white/10' : 'bg-slate-900/6'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{t('common:cellNav.bringOuter')}</span>
                </button>
              ) : (
                <div className="no-scrollbar flex items-center gap-1 overflow-x-auto px-1">
                  {cellStates.map((cell) => {
                    const colorName = getColorLabel(t, nFaces, cell.faceIndex);
                    const isCenter = cell.status === 'center';
                    const isCulled = cell.status === 'culled';

                    return (
                      <button
                        key={cell.faceIndex}
                        type="button"
                        onClick={() => handleSelectCell(cell.faceIndex, isCulled)}
                        aria-label={colorName}
                        title={colorName}
                        className={`relative flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md transition-transform active:scale-90 ${
                          isCulled && spotlightOuter
                            ? 'animate-pulse border-2 border-dashed ring-2 ring-amber-400'
                            : isCenter
                              ? isDark
                                ? 'ring-2 ring-white ring-offset-1 ring-offset-slate-900'
                                : 'ring-2 ring-slate-900 ring-offset-1 ring-offset-white'
                              : isCulled
                                ? 'border-2 border-dashed'
                                : 'border border-black/15'
                        }`}
                        style={{
                          backgroundColor: isCulled ? 'transparent' : cell.colorHex,
                          borderColor: isCulled ? cell.colorHex : undefined,
                        }}
                      >
                        {isCulled && (
                          <span
                            className="h-2 w-2 rounded-[2px] opacity-70"
                            style={{ backgroundColor: cell.colorHex }}
                          />
                        )}
                        {showSymbols && !isCulled && (
                          <span className="text-[9px] font-black text-slate-950/80 drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)]">
                            {cell.faceIndex + 1}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className={`mx-0.5 h-4 w-px shrink-0 ${isDark ? 'bg-white/12' : 'bg-slate-900/12'}`} />

              <button
                type="button"
                onClick={resetView}
                title={t('common:cellNav.resetView')}
                aria-label={t('common:cellNav.resetView')}
                className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition active:scale-90 ${
                  isDark ? 'text-slate-200 hover:bg-white/12' : 'text-slate-700 hover:bg-slate-900/10'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setCellNavCollapsed(true)}
                title={t('common:cellNav.collapse')}
                aria-label={t('common:cellNav.collapse')}
                className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition active:scale-90 ${
                  isDark ? 'text-slate-400 hover:bg-white/12' : 'text-slate-500 hover:bg-slate-900/10'
                }`}
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      )}

      {/* Desktop (>= 768px): 2×4 Card + Reset View button (unchanged) */}
      <div className="fixed bottom-4 left-4 z-20 hidden flex-col items-start gap-2 md:flex">
        <div className={`rounded-2xl border p-2.5 shadow-xl backdrop-blur-xl ${panelClass}`}>
          <div className="mb-2 flex items-center justify-between gap-3 px-0.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide opacity-80">
              <Compass className="h-3.5 w-3.5 text-sky-400" />
              <span>{t('common:cellNav.title')}</span>
            </div>
            {isCompact && (
              <span className="rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                {t('common:cellNav.compactBadge', { count: nFaces })}
              </span>
            )}
          </div>

          {isCompact ? (
            <button
              type="button"
              onClick={bringOuterCellToCenter}
              className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                isDark
                  ? 'border-white/10 bg-white/8 hover:bg-white/15'
                  : 'border-slate-900/10 bg-slate-900/6 hover:bg-slate-900/12'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              {t('common:cellNav.bringOuter')}
            </button>
          ) : (
            <div className={`grid gap-1.5 ${nFaces <= 6 ? 'grid-cols-3' : 'grid-cols-4'}`}>
              {cellStates.map((cell) => {
                const colorName = getColorLabel(t, nFaces, cell.faceIndex);
                const statusText =
                  cell.status === 'center'
                    ? t('common:cellNav.center')
                    : cell.status === 'culled'
                      ? t('common:cellNav.hidden')
                      : t('common:cellNav.visible');

                const isCenter = cell.status === 'center';
                const isCulled = cell.status === 'culled';

                return (
                  <button
                    key={cell.faceIndex}
                    type="button"
                    onClick={() => handleSelectCell(cell.faceIndex, isCulled)}
                    title={`${colorName} · ${statusText}`}
                    aria-label={`${colorName} (${statusText})`}
                    className={`group relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-transform hover:scale-110 active:scale-95 ${
                      isCulled && spotlightOuter
                        ? 'z-10 scale-110 animate-pulse border-2 border-dashed ring-4 ring-amber-400'
                        : isCenter
                          ? isDark
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900'
                            : 'ring-2 ring-slate-900 ring-offset-2 ring-offset-white'
                          : isCulled
                            ? 'border-2 border-dashed'
                            : 'border border-black/15 shadow-sm'
                    }`}
                    style={{
                      backgroundColor: isCulled ? 'transparent' : cell.colorHex,
                      borderColor: isCulled ? cell.colorHex : undefined,
                    }}
                  >
                    {isCulled && (
                      <span
                        className="h-2.5 w-2.5 rounded-sm opacity-65"
                        style={{ backgroundColor: cell.colorHex }}
                      />
                    )}
                    {showSymbols && !isCulled && (
                      <span className="text-[10px] font-black text-slate-950/80 drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)]">
                        {cell.faceIndex + 1}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Compact legend for non-compact puzzles */}
          {!isCompact && (
            <div className="mt-2 flex items-center gap-2.5 px-0.5 text-[10px] opacity-60">
              <span className="inline-flex items-center gap-1">
                <span
                  className={`inline-block h-2 w-2 rounded-[2px] ${
                    isDark ? 'bg-slate-200 ring-1 ring-white' : 'bg-slate-700 ring-1 ring-slate-900'
                  }`}
                />
                {t('common:cellNav.centerShort')}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className={`inline-block h-2 w-2 rounded-[2px] border border-dashed ${isDark ? 'border-slate-300' : 'border-slate-600'}`} />
                {t('common:cellNav.hiddenShort')}
              </span>
            </div>
          )}
        </div>

        {/* Adjacent Reset View button */}
        <button
          type="button"
          onClick={resetView}
          title={t('common:cellNav.resetView')}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium shadow-lg backdrop-blur-xl transition ${panelClass} ${
            isDark ? 'hover:bg-slate-800/80' : 'hover:bg-white/95'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5 opacity-80" />
          <span>{t('common:cellNav.resetView')}</span>
        </button>
      </div>
    </>
  );
}
