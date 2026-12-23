import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { CubeController, CubeScene } from './renderer';
import { useAppStore } from './store/useAppStore';
import { CellNavigator } from './ui/canvas/CellNavigator';
import { PointerTooltip } from './ui/common/PointerTooltip';
import { UndoToast } from './ui/common/UndoToast';
import { TopHud } from './ui/layout/TopHud';
import { FormulaSandbox } from './ui/learn/FormulaSandbox';
import { LearnDrawer } from './ui/learn/LearnDrawer';
import { OnboardingTour } from './ui/learn/OnboardingTour';
import { MacroDrawer } from './ui/modals/MacroDrawer';
import { PuzzlePickerModal } from './ui/modals/PuzzlePickerModal';
import { ResultModal } from './ui/modals/ResultModal';
import { SettingsDrawer } from './ui/modals/SettingsDrawer';
import { ShareModal } from './ui/modals/ShareModal';
import { ActionDock } from './ui/tools/ActionDock';
import { CoachPopover } from './ui/tools/CoachPopover';
import { ReplayBar } from './ui/tools/ReplayBar';
import { TouchTwistBar } from './ui/tools/TouchTwistBar';
import { getPuzzleDisplayName } from './ui/helpers';

export default function App() {
  const { t } = useTranslation(['common', 'puzzle']);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const theme = useAppStore((s) => s.theme);
  const loading = useAppStore((s) => s.loading);
  const error = useAppStore((s) => s.error);
  const activePuzzleFile = useAppStore((s) => s.activePuzzleFile);
  const catalog = useAppStore((s) => s.catalog);
  const loadPuzzle = useAppStore((s) => s.loadPuzzle);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const store = useAppStore.getState();

    // Throttle view change refreshes for the Cell Navigator (~15 Hz max).
    let viewChangeTimer: number | null = null;
    const scheduleCellRefresh = () => {
      if (viewChangeTimer !== null) return;
      viewChangeTimer = window.setTimeout(() => {
        viewChangeTimer = null;
        useAppStore.getState().refreshCellStates();
      }, 65);
    };

    const cubeScene = new CubeScene(container, {
      theme: store.theme,
      paletteMode: store.paletteMode,
      animSpeed: store.animSpeed,
      faceShrink: store.faceShrink,
      stickerShrink: store.stickerShrink,
      eyeW: store.eyeW,
      showSymbols: store.showSymbols,
      onStats: ({ fps }) => useAppStore.getState().setFps(fps),
      onViewChange: scheduleCellRefresh,
    });

    const controller = new CubeController(cubeScene, {
      getSliceMask: () => useAppStore.getState().activeSliceMask,
      isTwistAllowed: (pick, dir, sliceMask) => {
        const s = useAppStore.getState();
        if (s.replayActive) return false;
        if (s.mode === 'formulas') {
          return s.checkFollowAlongTwist(pick.grip, dir, sliceMask);
        }
        return true;
      },
      onTwistCommitted: (grip, dir, sliceMask) => {
        useAppStore.getState().onTwistCommitted({ grip, dir, sliceMask });
      },
      onNonTwistableClick: (x, y) => {
        useAppStore.getState().showPointerTooltip(x, y, 'toast.nonTwistable');
      },
      onTouchSelect: (target) => {
        useAppStore.getState().setSelectedTouchTarget(target);
      },
    });

    useAppStore.getState().attachScene(cubeScene);
    void useAppStore.getState().bootstrap();

    const onResize = () => {
      const s = useAppStore.getState();
      s.setNarrowScreen(window.innerWidth < 768);
      s.syncViewportOffsets();
    };

    const onVisibility = () => {
      const s = useAppStore.getState();
      if (document.hidden) {
        s.flushCloudBeacon();
      }
      s.handleVisibilityChange(document.hidden);
    };

    const onPageHide = () => {
      useAppStore.getState().flushCloudBeacon();
    };

    const onUserActivity = () => {
      useAppStore.getState().recordUserActivity();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      const s = useAppStore.getState();

      if (e.key === 'Escape') {
        if (s.shareModalOpen) {
          s.setShareModalOpen(false);
        } else if (s.pickerOpen) {
          s.setPickerOpen(false);
        } else if (s.bookmarksOpen) {
          s.setBookmarksOpen(false);
        } else if (s.finderOpen) {
          s.setFinderOpen(false);
        } else if (s.coachOpen) {
          s.setCoachOpen(false);
        } else if (s.resultSummary) {
          s.dismissResultModal();
        } else if (s.macroDrawerOpen) {
          s.setMacroDrawerOpen(false);
        } else if (s.activeDrawer !== 'none') {
          s.closeDrawer();
        }
        return;
      }

      if (isInput || s.replayActive) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          s.redo();
        } else {
          s.undo();
        }
        return;
      }

      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        s.redo();
        return;
      }

      if (!mod && !e.altKey && e.key >= '1' && e.key <= '7') {
        const layerIdx = parseInt(e.key, 10) - 1;
        if (layerIdx < s.maxSlices) {
          s.setActiveSliceIndex(layerIdx);
        }
      }
    };

    const onHashChange = () => {
      void useAppStore.getState().handleHashChange();
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('pointerdown', onUserActivity, { passive: true });
    window.addEventListener('wheel', onUserActivity, { passive: true });
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      if (viewChangeTimer !== null) window.clearTimeout(viewChangeTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('pointerdown', onUserActivity);
      window.removeEventListener('wheel', onUserActivity);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
      controller.dispose();
      useAppStore.getState().attachScene(null);
      cubeScene.dispose();
    };
  }, []);

  const isDark = theme === 'dark';
  const currentEntry = catalog.find((c) => c.file === activePuzzleFile);
  const loadingName = getPuzzleDisplayName(t, activePuzzleFile, currentEntry?.name);

  return (
    <main
      className={`relative h-[100dvh] w-screen overflow-hidden overscroll-none select-none transition-colors duration-300 ${
        isDark
          ? 'bg-[radial-gradient(circle_at_50%_42%,#1e293b_0%,#0b1120_58%,#050811_100%)] text-slate-100'
          : 'bg-[radial-gradient(circle_at_50%_42%,#f8fafc_0%,#e2e8f0_65%,#cbd5e1_100%)] text-slate-900'
      }`}
    >
      {/* Full-viewport 4D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Top Glassmorphic HUD */}
      <TopHud />

      {/* Bottom-left Cell Navigator & Reset View */}
      <CellNavigator />

      {/* Bottom-center Layer / Piece Filter / Piece Finder Dock */}
      <ActionDock />

      {/* Two-step Anti-Misclick Touch Twist Confirmation Pill */}
      <TouchTwistBar />

      {/* Bottom-center Immersive Replay Bar */}
      <ReplayBar />

      {/* Right Drawers (single slot coordinated with canvas viewOffset) */}
      <SettingsDrawer />
      <MacroDrawer />
      <FormulaSandbox />
      <LearnDrawer />

      {/* Heuristic Coach Floating Popover */}
      <CoachPopover />

      {/* Interactive 2D -> 3D -> 4D Onboarding Tour */}
      <OnboardingTour />

      {/* Modals & Transient Overlays */}
      <PuzzlePickerModal />
      <ShareModal />
      <ResultModal />
      <UndoToast />
      <PointerTooltip />

      {/* Loading Indicator */}
      {loading && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center">
          <div
            className={`rounded-2xl border px-5 py-3 text-xs font-semibold shadow-2xl backdrop-blur-xl ${
              isDark
                ? 'border-white/12 bg-slate-900/80 text-slate-100'
                : 'border-slate-900/12 bg-white/85 text-slate-900'
            }`}
          >
            {t('app.loading', { name: loadingName })}
          </div>
        </div>
      )}

      {/* Error Overlay */}
      {error && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div
            className={`max-w-sm rounded-3xl border p-5 text-center shadow-2xl ${
              isDark
                ? 'border-rose-500/30 bg-slate-900/95 text-slate-100'
                : 'border-rose-600/25 bg-white/95 text-slate-900'
            }`}
          >
            <p className="text-xs font-medium text-rose-400">
              {t('app.loadError', { message: error })}
            </p>
            <button
              type="button"
              onClick={() => void loadPuzzle(activePuzzleFile)}
              className="mt-4 cursor-pointer rounded-xl bg-rose-500 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-600"
            >
              {t('app.retry')}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
