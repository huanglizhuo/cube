import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Copy,
  Download,
  FileUp,
  GitFork,
  Link2,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Share2,
  ShieldAlert,
  Upload,
  Users,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useTranslation } from 'react-i18next';
import {
  buildShareUrl,
  exportMc4dLog,
  parseMc4dLog,
} from '../../engine';
import { buildCloudSaveUrl } from '../../storage/cloudSave';
import { getActivePuzzleDef, useAppStore } from '../../store/useAppStore';
import { getPuzzleDisplayName } from '../helpers';

type ShareTab = 'cloud' | 'export' | 'import';
type CloudLinkMode = 'readonly' | 'owner';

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

function formatSyncTime(ts: number | null): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ShareModal() {
  const { t } = useTranslation(['common', 'puzzle']);

  const open = useAppStore((s) => s.shareModalOpen);
  const theme = useAppStore((s) => s.theme);
  const mode = useAppStore((s) => s.mode);
  const activePuzzleFile = useAppStore((s) => s.activePuzzleFile);
  const catalog = useAppStore((s) => s.catalog);
  const moveCount = useAppStore((s) => s.moveCount);
  const isSolved = useAppStore((s) => s.isSolved);
  const replayActive = useAppStore((s) => s.replayActive);

  const cloudSaveId = useAppStore((s) => s.cloudSaveId);
  const cloudCanEdit = useAppStore((s) => s.cloudCanEdit);
  const cloudEditToken = useAppStore((s) => s.cloudEditToken);
  const cloudAutoSync = useAppStore((s) => s.cloudAutoSync);
  const cloudSyncStatus = useAppStore((s) => s.cloudSyncStatus);
  const cloudLastSyncedAt = useAppStore((s) => s.cloudLastSyncedAt);
  const cloudError = useAppStore((s) => s.cloudError);

  const setShareModalOpen = useAppStore((s) => s.setShareModalOpen);
  const getCurrentHistoryMoves = useAppStore((s) => s.getCurrentHistoryMoves);
  const enterReplay = useAppStore((s) => s.enterReplay);
  const importMovesAndPlay = useAppStore((s) => s.importMovesAndPlay);
  const showUndoToast = useAppStore((s) => s.showUndoToast);
  const saveToCloud = useAppStore((s) => s.saveToCloud);
  const syncCloudNow = useAppStore((s) => s.syncCloudNow);
  const setCloudAutoSync = useAppStore((s) => s.setCloudAutoSync);

  const [tab, setTab] = useState<ShareTab>('cloud');
  const [cloudLinkMode, setCloudLinkMode] = useState<CloudLinkMode>('readonly');
  const [qrSvg, setQrSvg] = useState('');
  const [copiedKey, setCopiedKey] = useState<'cloud' | 'short' | null>(null);
  const [logText, setLogText] = useState('');
  const copyTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setCopiedKey(null);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    }
  }, [open]);

  // Fall back to read-only link view if current save isn't editable.
  useEffect(() => {
    if (!cloudCanEdit && cloudLinkMode === 'owner') {
      setCloudLinkMode('readonly');
    }
  }, [cloudCanEdit, cloudLinkMode]);

  const currentMoves = useMemo(() => {
    if (!open) return [];
    return getCurrentHistoryMoves();
  }, [open, moveCount, activePuzzleFile, replayActive, getCurrentHistoryMoves]);

  const shareUrl = useMemo(() => {
    if (!open || typeof window === 'undefined') return '';
    return buildShareUrl(window.location.href, activePuzzleFile, currentMoves);
  }, [open, activePuzzleFile, currentMoves]);

  const activeCloudUrl = useMemo(() => {
    if (!open || !cloudSaveId || typeof window === 'undefined') return '';
    const token =
      cloudLinkMode === 'owner' && cloudCanEdit && cloudEditToken
        ? cloudEditToken
        : undefined;
    return buildCloudSaveUrl(window.location.origin, cloudSaveId, token);
  }, [open, cloudSaveId, cloudLinkMode, cloudCanEdit, cloudEditToken]);

  useEffect(() => {
    let cancelled = false;
    if (!open || tab !== 'cloud' || !activeCloudUrl) {
      setQrSvg('');
      return;
    }
    void QRCode.toString(activeCloudUrl, {
      type: 'svg',
      margin: 1,
      width: 168,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((svg) => {
        if (!cancelled) setQrSvg(svg);
      })
      .catch(() => {
        if (!cancelled) setQrSvg('');
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab, activeCloudUrl]);

  const parsedPreview = useMemo(() => {
    if (!logText.trim()) return null;
    return parseMc4dLog(logText, catalog);
  }, [logText, catalog]);

  if (!open) return null;

  const isDark = theme === 'dark';
  const currentEntry = catalog.find((c) => c.file === activePuzzleFile);
  const puzzleName = getPuzzleDisplayName(t, activePuzzleFile, currentEntry?.name);
  const stem = activePuzzleFile.replace(/\.mc4d$/, '');
  const canCloudSaveHere = mode === 'free' && !replayActive;
  const isSavingCloud = cloudSyncStatus === 'saving';

  const handleCopy = async (text: string, which: 'cloud' | 'short') => {
    if (!text) return;
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedKey(which);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedKey(null);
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

  const statusBadge = () => {
    if (cloudSyncStatus === 'saving') {
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isDark ? 'bg-sky-500/20 text-sky-200' : 'bg-sky-500/15 text-sky-700'
          }`}
        >
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>{t('common:share.statusSaving')}</span>
        </span>
      );
    }
    if (cloudSyncStatus === 'saved') {
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isDark ? 'bg-emerald-500/20 text-emerald-200' : 'bg-emerald-500/15 text-emerald-700'
          }`}
        >
          <CheckCircle2 className="h-3 w-3" />
          <span>{t('common:share.statusSaved')}</span>
        </span>
      );
    }
    if (cloudSyncStatus === 'error') {
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isDark ? 'bg-rose-500/20 text-rose-200' : 'bg-rose-500/15 text-rose-700'
          }`}
        >
          <CloudOff className="h-3 w-3" />
          <span>{t('common:share.statusError')}</span>
        </span>
      );
    }
    return null;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm animate-fade-in sm:p-4"
      onClick={() => setShareModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('common:share.title')}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border shadow-2xl backdrop-blur-2xl ${
          isDark
            ? 'border-white/12 bg-slate-900/95 text-slate-100'
            : 'border-slate-900/12 bg-white/96 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-start justify-between border-b px-4 py-3.5 sm:px-6 sm:py-4 ${
            isDark ? 'border-white/10' : 'border-slate-900/10'
          }`}
        >
          <div className="flex items-start gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white shadow-md">
              <Share2 className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold tracking-tight sm:text-base">
                {t('common:share.title')}
              </h2>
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
        <div className="px-4 pt-3 sm:px-6 sm:pt-4">
          <div
            className={`grid grid-cols-3 gap-1 rounded-2xl p-1 ${
              isDark ? 'bg-black/30' : 'bg-slate-900/6'
            }`}
          >
            <button
              type="button"
              onClick={() => setTab('cloud')}
              className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11px] font-semibold transition sm:gap-1.5 sm:text-xs ${
                tab === 'cloud'
                  ? isDark
                    ? 'bg-sky-500/25 text-sky-100 shadow-sm'
                    : 'bg-white text-sky-700 shadow-sm'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              <Cloud className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t('common:share.tabCloud')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('export')}
              className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11px] font-semibold transition sm:gap-1.5 sm:text-xs ${
                tab === 'export'
                  ? isDark
                    ? 'bg-sky-500/25 text-sky-100 shadow-sm'
                    : 'bg-white text-sky-700 shadow-sm'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              <Link2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t('common:share.tabExport')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('import')}
              className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11px] font-semibold transition sm:gap-1.5 sm:text-xs ${
                tab === 'import'
                  ? isDark
                    ? 'bg-sky-500/25 text-sky-100 shadow-sm'
                    : 'bg-white text-sky-700 shadow-sm'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              <FileUp className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t('common:share.tabImport')}</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-6 sm:py-4">
          {tab === 'cloud' ? (
            <div className="space-y-3.5">
              {/* Current state summary */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${
                  isDark
                    ? 'border-white/10 bg-white/5 text-slate-200'
                    : 'border-slate-900/8 bg-slate-900/4 text-slate-800'
                }`}
              >
                <span>
                  {t('common:share.currentSummary', {
                    puzzle: puzzleName,
                    count: currentMoves.length,
                  })}
                </span>
                {isSolved && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                    {t('common:hud.solvedBadge')}
                  </span>
                )}
              </div>

              {!canCloudSaveHere ? (
                <div
                  className={`flex items-start gap-2 rounded-2xl border px-3.5 py-3 text-xs ${
                    isDark
                      ? 'border-amber-400/25 bg-amber-500/10 text-amber-200'
                      : 'border-amber-500/35 bg-amber-50 text-amber-900'
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{t('common:share.cloudFreeModeOnly')}</span>
                </div>
              ) : !cloudSaveId ? (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed opacity-75">
                    {t('common:share.cloudIntro')}
                  </p>
                  <button
                    type="button"
                    disabled={isSavingCloud}
                    onClick={() => void saveToCloud(false)}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-500 py-3 text-sm font-semibold text-white shadow-lg transition hover:from-sky-400 hover:to-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSavingCloud ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Cloud className="h-4 w-4" />
                    )}
                    <span>
                      {isSavingCloud
                        ? t('common:share.statusSaving')
                        : t('common:share.saveToCloud')}
                    </span>
                  </button>
                  {cloudError && (
                    <div
                      className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                        isDark
                          ? 'border-rose-500/35 bg-rose-500/12 text-rose-200'
                          : 'border-rose-500/35 bg-rose-50 text-rose-700'
                      }`}
                    >
                      <CloudOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{cloudError}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3.5">
                  {/* UUID & sync status card */}
                  <div
                    className={`space-y-2.5 rounded-2xl border p-3.5 ${
                      isDark
                        ? 'border-white/10 bg-white/4'
                        : 'border-slate-900/10 bg-slate-50/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium opacity-65">
                          {t('common:share.cloudIdLabel')}
                        </span>
                        <code
                          className={`rounded-lg px-2 py-0.5 font-mono text-xs font-bold tracking-wide ${
                            isDark
                              ? 'bg-black/40 text-sky-300'
                              : 'bg-sky-500/10 text-sky-700'
                          }`}
                        >
                          {cloudSaveId}
                        </code>
                      </div>
                      {statusBadge()}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-70">
                      <span>
                        {cloudCanEdit
                          ? t('common:share.cloudRoleOwner')
                          : t('common:share.cloudRoleReadOnly')}
                      </span>
                      {cloudLastSyncedAt && (
                        <span className="tabular-nums">
                          {t('common:share.lastSyncedAt', {
                            time: formatSyncTime(cloudLastSyncedAt),
                          })}
                        </span>
                      )}
                    </div>

                    {cloudError && (
                      <div
                        className={`flex items-start gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] ${
                          isDark
                            ? 'border-rose-500/30 bg-rose-500/12 text-rose-200'
                            : 'border-rose-500/30 bg-rose-50 text-rose-700'
                        }`}
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{cloudError}</span>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex flex-wrap gap-2 pt-0.5">
                      {cloudCanEdit && (
                        <button
                          type="button"
                          disabled={isSavingCloud}
                          onClick={() => void syncCloudNow()}
                          className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-55 ${
                            isDark
                              ? 'bg-sky-500/25 text-sky-100 hover:bg-sky-500/35'
                              : 'bg-sky-600 text-white hover:bg-sky-700'
                          }`}
                        >
                          {isSavingCloud ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          <span>{t('common:share.syncNow')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isSavingCloud}
                        onClick={() => void saveToCloud(true)}
                        className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-55 ${
                          isDark
                            ? 'border-white/14 bg-white/8 text-slate-100 hover:bg-white/14'
                            : 'border-slate-900/14 bg-white text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <GitFork className="h-3.5 w-3.5" />
                        <span>{t('common:share.forkSave')}</span>
                      </button>
                    </div>

                    {/* Auto-sync toggle */}
                    {cloudCanEdit && (
                      <label className="flex cursor-pointer items-center justify-between gap-3 pt-1 text-xs">
                        <span className="font-medium opacity-85">
                          {t('common:share.autoSyncLabel')}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={cloudAutoSync}
                          onClick={() => setCloudAutoSync(!cloudAutoSync)}
                          className={`relative inline-flex h-5.5 w-10 shrink-0 cursor-pointer items-center rounded-full transition ${
                            cloudAutoSync
                              ? 'bg-emerald-500'
                              : isDark
                                ? 'bg-white/20'
                                : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                              cloudAutoSync ? 'translate-x-5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </label>
                    )}
                  </div>

                  {/* Link mode switcher */}
                  {cloudCanEdit && (
                    <div
                      className={`grid grid-cols-1 gap-1.5 rounded-2xl p-1 sm:grid-cols-2 ${
                        isDark ? 'bg-black/30' : 'bg-slate-900/6'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setCloudLinkMode('readonly')}
                        className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-semibold transition ${
                          cloudLinkMode === 'readonly'
                            ? isDark
                              ? 'bg-white/14 text-white shadow-sm'
                              : 'bg-white text-slate-900 shadow-sm'
                            : 'opacity-65 hover:opacity-100'
                        }`}
                      >
                        <Users className="h-3.5 w-3.5 shrink-0" />
                        <span>{t('common:share.linkModeFriend')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCloudLinkMode('owner')}
                        className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-semibold transition ${
                          cloudLinkMode === 'owner'
                            ? isDark
                              ? 'bg-amber-500/25 text-amber-100 shadow-sm'
                              : 'bg-amber-50 text-amber-900 shadow-sm'
                            : 'opacity-65 hover:opacity-100'
                        }`}
                      >
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>{t('common:share.linkModeOwner')}</span>
                      </button>
                    </div>
                  )}

                  {cloudLinkMode === 'owner' && cloudCanEdit && (
                    <div
                      className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                        isDark
                          ? 'border-amber-400/25 bg-amber-500/10 text-amber-200'
                          : 'border-amber-500/35 bg-amber-50 text-amber-900'
                      }`}
                    >
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{t('common:share.ownerTokenWarning')}</span>
                    </div>
                  )}

                  {/* QR Code Card */}
                  <div className="flex flex-col items-center gap-2.5 py-1">
                    <div className="flex h-[184px] w-[184px] items-center justify-center rounded-2xl bg-white p-2 shadow-lg ring-1 ring-slate-900/10">
                      {qrSvg ? (
                        <div
                          className="h-[168px] w-[168px] [&>svg]:h-full [&>svg]:w-full"
                          dangerouslySetInnerHTML={{ __html: qrSvg }}
                        />
                      ) : (
                        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
                      )}
                    </div>
                    <p className="text-center text-[11px] opacity-65">
                      {cloudLinkMode === 'owner' && cloudCanEdit
                        ? t('common:share.qrHintOwner')
                        : t('common:share.qrHintFriend')}
                    </p>
                  </div>

                  {/* Cloud URL + Copy */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={activeCloudUrl}
                      onFocus={(e) => e.currentTarget.select()}
                      className={`min-w-0 flex-1 rounded-xl border px-3 py-2 font-mono text-[11px] outline-none ${
                        isDark
                          ? 'border-white/12 bg-black/35 text-slate-200'
                          : 'border-slate-900/12 bg-slate-50 text-slate-800'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => void handleCopy(activeCloudUrl, 'cloud')}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                        copiedKey === 'cloud'
                          ? 'bg-emerald-500 text-slate-950'
                          : isDark
                            ? 'bg-sky-500/25 text-sky-100 hover:bg-sky-500/40'
                            : 'bg-sky-600 text-white hover:bg-sky-700'
                      }`}
                    >
                      {copiedKey === 'cloud' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {copiedKey === 'cloud'
                          ? t('common:share.copied')
                          : t('common:share.copyLink')}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : tab === 'export' ? (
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
                    onClick={() => void handleCopy(shareUrl, 'short')}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      copiedKey === 'short'
                        ? 'bg-emerald-500 text-slate-950'
                        : isDark
                          ? 'bg-sky-500/25 text-sky-100 hover:bg-sky-500/40'
                          : 'bg-sky-600 text-white hover:bg-sky-700'
                    }`}
                  >
                    {copiedKey === 'short' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {copiedKey === 'short'
                        ? t('common:share.copied')
                        : t('common:share.copyLink')}
                    </span>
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
