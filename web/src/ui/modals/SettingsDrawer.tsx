import { Info, Languages, Palette, RotateCcw, Sliders, Sparkles, X, Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AppLanguage } from '../../i18n';
import type { AnimSpeed, PaletteMode } from '../../renderer';
import { useAppStore } from '../../store/useAppStore';
import { SheetHandle } from '../common/SheetHandle';

export function SettingsDrawer() {
  const { t } = useTranslation('common');

  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const mobileSheetExpanded = useAppStore((s) => s.mobileSheetExpanded);
  const theme = useAppStore((s) => s.theme);
  const language = useAppStore((s) => s.language);
  const paletteMode = useAppStore((s) => s.paletteMode);
  const showSymbols = useAppStore((s) => s.showSymbols);
  const animSpeed = useAppStore((s) => s.animSpeed);
  const faceShrink = useAppStore((s) => s.faceShrink);
  const stickerShrink = useAppStore((s) => s.stickerShrink);
  const eyeW = useAppStore((s) => s.eyeW);
  const fps = useAppStore((s) => s.fps);

  const closeDrawer = useAppStore((s) => s.closeDrawer);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const setPaletteMode = useAppStore((s) => s.setPaletteMode);
  const setShowSymbols = useAppStore((s) => s.setShowSymbols);
  const setAnimSpeed = useAppStore((s) => s.setAnimSpeed);
  const setFaceShrink = useAppStore((s) => s.setFaceShrink);
  const setStickerShrink = useAppStore((s) => s.setStickerShrink);
  const setEyeW = useAppStore((s) => s.setEyeW);
  const resetVisualDefaults = useAppStore((s) => s.resetVisualDefaults);
  const startTour = useAppStore((s) => s.startTour);

  if (activeDrawer !== 'settings') return null;

  const isDark = theme === 'dark';

  const languages: Array<{ id: AppLanguage; label: string }> = [
    { id: 'zh-CN', label: t('settings.languageZh') },
    { id: 'en-US', label: t('settings.languageEn') },
  ];

  const palettes: Array<{ id: PaletteMode; label: string }> = [
    { id: 'default', label: t('settings.paletteDefault') },
    { id: 'colorblind', label: t('settings.paletteColorblind') },
  ];

  const speeds: Array<{ id: AnimSpeed; label: string }> = [
    { id: 'slow', label: t('settings.speedSlow') },
    { id: 'normal', label: t('settings.speedNormal') },
    { id: 'fast', label: t('settings.speedFast') },
  ];

  const spacingPresets: Array<{
    id: 'compact' | 'balanced' | 'classic';
    label: string;
    faceShrink: number;
    stickerShrink: number;
    eyeW: number;
  }> = [
    { id: 'compact', label: t('settings.presetCompact'), faceShrink: 0.85, stickerShrink: 0.85, eyeW: 2.0 },
    { id: 'balanced', label: t('settings.presetBalanced'), faceShrink: 0.60, stickerShrink: 0.65, eyeW: 1.50 },
    { id: 'classic', label: t('settings.presetClassic'), faceShrink: 0.40, stickerShrink: 0.50, eyeW: 1.05 },
  ];

  const sectionCard = isDark
    ? 'border-white/8 bg-white/[0.04]'
    : 'border-slate-900/8 bg-slate-900/[0.03]';

  return (
    <aside
      aria-label={t('settings.title')}
      className={`fixed inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden rounded-t-3xl border border-b-0 pb-[env(safe-area-inset-bottom)] shadow-2xl backdrop-blur-2xl transition-[height] duration-300 ease-out animate-sheet-in md:inset-x-auto md:bottom-3 md:right-3 md:top-[68px] md:h-auto md:w-[min(360px,calc(100vw-1.5rem))] md:rounded-3xl md:border-b md:pb-0 md:animate-drawer-in ${
        mobileSheetExpanded ? 'h-[84dvh]' : 'h-[46dvh]'
      } ${
        isDark
          ? 'border-white/12 bg-slate-900/88 text-slate-100'
          : 'border-slate-900/12 bg-white/92 text-slate-900'
      }`}
    >
      <SheetHandle />
      {/* Header */}
      <div className={`flex shrink-0 items-center justify-between border-b px-5 py-2.5 md:py-3.5 ${isDark ? 'border-white/10' : 'border-slate-900/10'}`}>
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-bold">{t('settings.title')}</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="tabular-nums text-[10px] font-medium opacity-55">
            {t('hud.fps', { fps })}
          </span>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label={t('nav.close')}
            className={`cursor-pointer rounded-xl p-1 transition ${
              isDark ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-slate-900/8'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
        {/* Language */}
        <section className={`space-y-2.5 rounded-2xl border p-3.5 ${sectionCard}`}>
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Languages className="h-3.5 w-3.5 text-sky-400" />
            <span>{t('settings.language')}</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {languages.map((lang) => {
              const active = language === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setLanguage(lang.id)}
                  className={`cursor-pointer rounded-xl border py-1.5 text-xs font-semibold transition ${
                    active
                      ? isDark
                        ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                        : 'border-sky-600 bg-sky-600 text-white'
                      : isDark
                        ? 'border-white/8 hover:bg-white/8'
                        : 'border-slate-900/8 hover:bg-slate-900/5'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Palette */}
        <section className={`space-y-3 rounded-2xl border p-3.5 ${sectionCard}`}>
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Palette className="h-3.5 w-3.5 text-sky-400" />
            <span>{t('settings.palette')}</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {palettes.map((p) => {
              const active = paletteMode === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPaletteMode(p.id)}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                    active
                      ? isDark
                        ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                        : 'border-sky-600 bg-sky-50 text-sky-800'
                      : isDark
                        ? 'border-white/8 hover:bg-white/8'
                        : 'border-slate-900/8 hover:bg-slate-900/5'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <label className="flex cursor-pointer items-start justify-between gap-3 pt-1">
            <div>
              <div className="text-xs font-semibold">{t('settings.showSymbols')}</div>
              <div className="text-[11px] opacity-60">{t('settings.showSymbolsDesc')}</div>
            </div>
            <input
              type="checkbox"
              checked={showSymbols}
              onChange={(e) => setShowSymbols(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-sky-500"
            />
          </label>
        </section>

        {/* Animation Speed */}
        <section className={`space-y-2.5 rounded-2xl border p-3.5 ${sectionCard}`}>
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Zap className="h-3.5 w-3.5 text-amber-400" />
            <span>{t('settings.animSpeed')}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {speeds.map((sp) => {
              const active = animSpeed === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setAnimSpeed(sp.id)}
                  className={`cursor-pointer rounded-xl border py-1.5 text-xs font-semibold transition ${
                    active
                      ? isDark
                        ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                        : 'border-sky-600 bg-sky-600 text-white'
                      : isDark
                        ? 'border-white/8 hover:bg-white/8'
                        : 'border-slate-900/8 hover:bg-slate-900/5'
                  }`}
                >
                  {sp.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Geometry & Projection Sliders */}
        <section className={`space-y-3.5 rounded-2xl border p-3.5 ${sectionCard}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">{t('settings.geometry')}</span>
            <button
              type="button"
              onClick={resetVisualDefaults}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-sky-400 hover:underline"
            >
              <RotateCcw className="h-3 w-3" />
              {t('settings.resetDefaults')}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {spacingPresets.map((preset) => {
              const active =
                Math.abs(faceShrink - preset.faceShrink) < 0.005 &&
                Math.abs(stickerShrink - preset.stickerShrink) < 0.005 &&
                Math.abs(eyeW - preset.eyeW) < 0.01;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setFaceShrink(preset.faceShrink);
                    setStickerShrink(preset.stickerShrink);
                    setEyeW(preset.eyeW);
                  }}
                  className={`cursor-pointer rounded-xl border py-1.5 text-xs font-semibold transition ${
                    active
                      ? isDark
                        ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                        : 'border-sky-600 bg-sky-600 text-white'
                      : isDark
                        ? 'border-white/8 hover:bg-white/8'
                        : 'border-slate-900/8 hover:bg-slate-900/5'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="opacity-80">{t('settings.faceShrink')}</span>
              <span className="tabular-nums font-semibold">{faceShrink.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.0}
              step={0.01}
              value={faceShrink}
              onChange={(e) => setFaceShrink(parseFloat(e.target.value))}
              className="w-full cursor-pointer accent-sky-500"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="opacity-80">{t('settings.stickerShrink')}</span>
              <span className="tabular-nums font-semibold">{stickerShrink.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.0}
              step={0.01}
              value={stickerShrink}
              onChange={(e) => setStickerShrink(parseFloat(e.target.value))}
              className="w-full cursor-pointer accent-sky-500"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="opacity-80">{t('settings.eyeW')}</span>
              <span className="tabular-nums font-semibold">{eyeW.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={1.05}
              max={4.5}
              step={0.05}
              value={eyeW}
              onChange={(e) => setEyeW(parseFloat(e.target.value))}
              className="w-full cursor-pointer accent-sky-500"
            />
            <p className="text-[10px] opacity-55">{t('settings.eyeWHint')}</p>
          </div>
        </section>

        {/* Controls hint */}
        <p className="hidden px-1 text-center text-[11px] opacity-55 md:block">{t('hud.hints')}</p>
        <p className="px-1 text-center text-[11px] opacity-55 md:hidden">{t('touch.hint')}</p>

        {/* Replay 4D Tour */}
        <button
          type="button"
          onClick={startTour}
          className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-semibold transition ${
            isDark
              ? 'border-sky-400/30 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
              : 'border-sky-600/30 bg-sky-50 text-sky-700 hover:bg-sky-100'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {t('settings.startTour')}
        </button>

        {/* About & Attribution */}
        <section className={`space-y-1.5 rounded-2xl border p-3.5 text-[11px] ${sectionCard}`}>
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Info className="h-3.5 w-3.5 text-sky-400" />
            <span>{t('settings.about')}</span>
          </div>
          <p className="leading-relaxed opacity-75">{t('settings.aboutText')}</p>
          <p className="leading-relaxed opacity-60">{t('settings.aboutCredits')}</p>
        </section>
      </div>
    </aside>
  );
}
