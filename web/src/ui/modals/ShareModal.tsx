import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileUp,
  Link2,
  Play,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  buildShareUrl,
  exportMc4dLog,
  parseMc4dLog,
} from '../../engine';
import { getActivePuzzleDef, useAppStore } from '../../store/useAppStore';
import { getPuzzleDisplayName } from '../helpers';

type ShareTab = 'export' | 'import';

const LONG_URL_THRESHOLD = 1600;

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback.
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ShareModal() {
  const { t } = useTranslation(['common', 'puzzle']);

  const open = useAppStore((s) => s.shareModalOpen);
  const theme = useAppStore((s) => s.theme);
  const activePuzzleFile = useAppStore((s) => s.activePuzzleFile);
  const catalog = useAppStore((s) => s.catalog);
  const moveCount = useAppStore((s) => s.moveCount);
  const isSolved = useAppStore((s) => s.isSolved);
  const replayActive = useAppStore((s) => s.replayActive);

  const setShareModalOpen = useAppStore((s) => s.setShareModalOpen);
  const getCurrentHistoryMoves = useAppStore((s) => s.getCurrentHistoryMoves);
  const enterReplay = useAppStore((s) => s.enterReplay);
  const importMovesAndPlay = useAppStore((s) => s.importMovesAndPlay);
  const showUndoToast = useAppStore((s) => s.showUndoToast);

  const [tab, setTab] = useState<ShareTab>('export');
  const [copied, setCopied] = useState(false);
  const [logText, setLogText] = useState('');
  const copyTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    }
  }, [open]);

  const currentMoves = useMemo(() => {
    if (!open) return [];
    return getCurrentHistoryMoves();
  }, [open, moveCount, activePuzzleFile, replayActive, getCurrentHistoryMoves]);

  const shareUrl = useMemo(() => {
    if (!open || typeof window === 'undefined') return '';
    return buildShareUrl(window.location.href, activePuzzleFile, currentMoves);
  }, [open, activePuzzleFile, currentMoves]);

  const parsedPreview = useMemo(() => {
    if (!logText.trim()) return null;
    return parseMc4dLog(logText, catalog);
  }, [logText, catalog]);

  if (!open) return null;

  const isDark = theme === 'dark';
  const currentEntry = catalog.find((c) => c.file === activePuzzleFile);
  const puzzleName = getPuzzleDisplayName(t, activePuzzleFile, currentEntry?.name);
  const stem = activePuzzleFile.replace(/\.mc4d$/, '');

  const handleCopy = async () => {
    if (!shareUrl) return;
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 2000);
    }
  };

  const handleReplayCurrent = () => {
    const source = isSolved && currentMoves.length > 0 ? 'solve' : 'share';
    void enterReplay(activePuzzleFile, currentMoves, source, undefined, 0);
  };

  const handleExportLog = () => {
    const def = getActivePuzzleDef();
    if (!def) return;
    const content = exportMc4dLog(def, currentMoves);
    const filename = `${stem}-${currentMoves.length}moves.log`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showUndoToast({
      messageKey: 'toast.logExported',
      messageParams: { file: filename },
      canUndo: false,
    });
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setLogText(text);
    // Reset input so re-selecting the same file still fires onChange.
    e.target.value = '';
  };

  const formatParseError = (): string => {
    if (!parsedPreview || parsedPreview.ok) return '';
    if (parsedPreview.error === 'Empty log input') {
      return t('common:share.errorEmpty');
    }
    if (parsedPreview.error === 'Invalid or missing MagicCube4D header') {
      return t('common:share.errorHeader');
    }
    if (
      parsedPreview.error?.startsWith('Unsupported or unknown puzzle:') &&
      parsedPreview.schlafli &&
      parsedPreview.length !== null
    ) {
      return t('common:share.errorUnknownPuzzle', {
        schlafli: parsedPreview.schlafli,
        length: parsedPreview.length,
      });
    }
    return t('common:share.importError', { message: parsedPreview.error ?? '' });
  };

  const matchedEntry =
    parsedPreview?.ok && parsedPreview.puzzleFile
      ? catalog.find((c) => c.file === parsedPreview.puzzleFile)
      : undefined;
  const matchedPuzzleName =
    parsedPreview?.ok && parsedPreview.puzzleFile
      ? getPuzzleDisplayName(t, parsedPreview.puzzleFile, matchedEntry?.name)
      : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm animate-fade-in"
      onClick={() => setShareModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('common:share.title')}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border shadow-2xl backdrop-blur-2xl ${
          isDark
            ? 'border-white/12 bg-slate-900/95 text-slate-100'
            : 'border-slate-900/12 bg-white/96 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-start justify-between border-b px-6 py-4 ${
            isDark ? 'border-white/10' : 'border-slate-900/10'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white shadow-md">
              <Share2 className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">{t('common:share.title')}</h2>
              <p className="mt-0.5 text-[11px] opacity-65">{t('common:share.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShareModalOpen(false)}
            aria-label={t('common:share.close')}
            className={`cursor-pointer rounded-xl p-1.5 transition ${
              isDark
                ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                : 'text-slate-500 hover:bg-slate-900/8'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="px-6 pt-4">
          <div
            className={`grid grid-cols-2 gap-1 rounded-2xl p-1 ${
              isDark ? 'bg-black/30' : 'bg-slate-900/6'
            }`}
          >
            <button
              type="button"
              onClick={() => setTab('export')}
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                tab === 'export'
                  ? isDark
                    ? 'bg-sky-500/25 text-sky-100 shadow-sm'
                    : 'bg-white text-sky-700 shadow-sm'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>{t('common:share.tabExport')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('import')}
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                tab === 'import'
                  ? isDark
                    ? 'bg-sky-500/25 text-sky-100 shadow-sm'
                    : 'bg-white text-sky-700 shadow-sm'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>{t('common:share.tabImport')}</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {tab === 'export' ? (
            <div className="space-y-4">
              {/* Current state summary */}
              <div
                className={`rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${
                  isDark
                    ? 'border-white/10 bg-white/5 text-slate-200'
                    : 'border-slate-900/8 bg-slate-900/4 text-slate-800'
                }`}
              >
                {t('common:share.currentSummary', {
                  puzzle: puzzleName,
                  count: currentMoves.length,
                })}
              </div>

              {/* URL Share Section */}
              <div className="space-y-2">
                <label className="text-xs font-semibold opacity-85">
                  {t('common:share.urlLabel')}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className={`min-w-0 flex-1 rounded-xl border px-3 py-2 font-mono text-[11px] outline-none ${
                      isDark
                        ? 'border-white/12 bg-black/35 text-slate-200'
                        : 'border-slate-900/12 bg-slate-50 text-slate-800'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      copied
                        ? 'bg-emerald-500 text-slate-950'
                        : isDark
                          ? 'bg-sky-500/25 text-sky-100 hover:bg-sky-500/40'
                          : 'bg-sky-600 text-white hover:bg-sky-700'
                    }`}
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? t('common:share.copied') : t('common:share.copyLink')}</span>
                  </button>
                </div>
                <p className="text-[11px] opacity-60">
                  {currentMoves.length === 0
                    ? t('common:share.urlEmptyHint')
                    : t('common:share.urlHint')}
                </p>
                {shareUrl.length > LONG_URL_THRESHOLD && (
                  <div
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                      isDark
                        ? 'border-amber-400/25 bg-amber-500/10 text-amber-200'
                        : 'border-amber-500/35 bg-amber-500/10 text-amber-800'
                    }`}
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('common:share.urlLongWarning')}</span>
                  </div>
                )}
              </div>

              {/* Replay Current Action */}
              <button
                type="button"
                onClick={handleReplayCurrent}
                disabled={currentMoves.length === 0}
                className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                  isDark
                    ? 'border-indigo-400/35 bg-indigo-500/20 text-indigo-100 hover:bg-indigo-500/30'
                    : 'border-indigo-500/30 bg-indigo-500/12 text-indigo-800 hover:bg-indigo-500/20'
                }`}
              >
                <Play className="h-3.5 w-3.5" />
                <span>{t('common:share.replayCurrent')}</span>
              </button>

              <div className={`h-px ${isDark ? 'bg-white/10' : 'bg-slate-900/10'}`} />

              {/* Export .log Section */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleExportLog}
                  className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-semibold transition ${
                    isDark
                      ? 'bg-white/10 text-slate-100 hover:bg-white/16'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  <Download className="h-4 w-4" />
                  <span>{t('common:share.exportLog')}</span>
                </button>
                <p className="text-center text-[11px] opacity-60">
                  {t('common:share.exportLogHint')}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Upload row */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold opacity-85">
                  {t('common:share.importLabel')}
                </span>
                <div className="flex items-center gap-2">
                  {logText.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setLogText('')}
                      className="cursor-pointer text-[11px] font-medium opacity-65 hover:opacity-100"
                    >
                      {t('common:share.clearInput')}
                    </button>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".log,.txt"
                    onChange={(e) => void handleFileSelected(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition ${
                      isDark
                        ? 'border-white/14 bg-white/8 text-slate-100 hover:bg-white/14'
                        : 'border-slate-900/14 bg-slate-900/5 text-slate-800 hover:bg-slate-900/10'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{t('common:share.uploadFile')}</span>
                  </button>
                </div>
              </div>

              {/* Paste textarea */}
              <textarea
                value={logText}
                onChange={(e) => setLogText(e.target.value)}
                rows={6}
                placeholder={t('common:share.pastePlaceholder')}
                className={`w-full resize-none rounded-2xl border p-3 font-mono text-[11px] leading-relaxed outline-none transition ${
                  isDark
                    ? 'border-white/12 bg-black/35 text-slate-100 placeholder:text-slate-500 focus:border-sky-400/60'
                    : 'border-slate-900/12 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-sky-600/60'
                }`}
              />

              {/* Live Parse Preview */}
              {parsedPreview && !parsedPreview.ok && (
                <div
                  className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
                    isDark
                      ? 'border-rose-500/35 bg-rose-500/12 text-rose-200'
                      : 'border-rose-500/35 bg-rose-50 text-rose-700'
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formatParseError()}</span>
                </div>
              )}

              {parsedPreview?.ok && parsedPreview.puzzleFile && (
                <div
                  className={`space-y-2 rounded-2xl border p-3.5 text-xs ${
                    isDark
                      ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                      : 'border-emerald-600/25 bg-emerald-50 text-emerald-950'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{t('common:share.previewTitle')}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <div className="opacity-65">{t('common:share.previewPuzzle')}</div>
                      <div className="mt-0.5 font-semibold">{matchedPuzzleName}</div>
                    </div>
                    <div>
                      <div className="opacity-65">{t('common:share.previewMoves')}</div>
                      <div className="mt-0.5 font-semibold tabular-nums">
                        {t('common:share.previewMovesValue', {
                          count: parsedPreview.moves.length,
                        })}
                      </div>
                    </div>
                  </div>
                  {parsedPreview.scrambleCount !== undefined && (
                    <div className="text-[11px] opacity-80">
                      {t('common:share.previewScramble', {
                        count: parsedPreview.scrambleCount,
                      })}
                    </div>
                  )}
                  {parsedPreview.warnings.length > 0 && (
                    <div
                      className={`rounded-xl border px-2.5 py-2 text-[10px] ${
                        isDark
                          ? 'border-amber-400/25 bg-amber-500/10 text-amber-200'
                          : 'border-amber-500/30 bg-amber-50 text-amber-900'
                      }`}
                    >
                      <div className="font-semibold">
                        {t('common:share.previewWarnings', {
                          count: parsedPreview.warnings.length,
                        })}
                      </div>
                      <ul className="mt-1 list-inside list-disc space-y-0.5 opacity-90">
                        {parsedPreview.warnings.slice(0, 4).map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Import Action Buttons */}
                  <div className="grid grid-cols-2 gap-2 pt-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void enterReplay(
                          parsedPreview.puzzleFile!,
                          parsedPreview.moves,
                          'log',
                          parsedPreview.scrambleCount,
                          0,
                        )
                      }
                      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
                        isDark
                          ? 'border-indigo-400/40 bg-indigo-500/25 text-indigo-100 hover:bg-indigo-500/35'
                          : 'border-indigo-600/30 bg-indigo-600 text-white hover:bg-indigo-700'
                      }`}
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{t('common:share.replayLog')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void importMovesAndPlay(
                          parsedPreview.puzzleFile!,
                          parsedPreview.moves,
                        )
                      }
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{t('common:share.importAndPlay')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
