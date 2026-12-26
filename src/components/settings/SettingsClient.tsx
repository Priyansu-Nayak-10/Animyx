'use client';

import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink, FileUp, Loader2 } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useToast } from '@/components/ui/Toast';
import { createClient } from '@/lib/supabase/client';
import {
  createTelegramLinkAction,
  disconnectTelegramAction,
  sendTelegramTestAction,
} from '@/lib/actions/alerts';
import {
  deleteUserAccountAction,
  deleteUserDataAction,
  exportUserDataAction,
  getTelegramStatusAction,
  importMalBatchAction,
  saveLastImportResultAction,
  updateNotificationPrefsAction,
  updateTimezoneAction,
  type LastImportResult,
  type MalImportRowInput,
  type NotificationPrefs,
  type TelegramLinkState,
} from '@/lib/actions/settings';
import { DeleteConfirmModal } from '@/components/profile/DeleteConfirmModal';
import { cn } from '@/lib/utils';

export interface SettingsInitialData {
  email: string;
  username: string;
  timezone: string | null;
  avatarUrl?: string | null;
  notifications?: NotificationPrefs;
  lastImportResult?: LastImportResult | null;
  isAdmin?: boolean;
  telegram?: TelegramLinkState | null;
}

interface ParsedMalPreviewRow extends MalImportRowInput {
  title: string;
  rawStatus: string;
}

const FALLBACK_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Europe/Rome',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Shanghai',
  'Asia/Singapore',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Australia/Sydney',
  'Pacific/Auckland',
];

function getAvailableTimezones(): string[] {
  try {
    const intlAny = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    if (typeof intlAny.supportedValuesOf === 'function') {
      const list = intlAny.supportedValuesOf('timeZone');
      if (list.length > 0) return list;
    }
  } catch {
    // fallback
  }
  return FALLBACK_TIMEZONES;
}

function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function formatLocalTimeNow(tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz.trim(),
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return '--:--';
  }
}

function mapMalStatus(
  raw: string,
): { status: MalImportRowInput['status']; tags: string[]; label: string } | null {
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'watching' || normalized === '1') {
    return { status: 'watching', tags: [], label: 'Watching' };
  }
  if (normalized === 'completed' || normalized === '2') {
    return { status: 'completed', tags: [], label: 'Completed' };
  }
  if (normalized === 'on-hold' || normalized === 'on hold' || normalized === '3') {
    return { status: 'watching', tags: ['on-hold'], label: 'On-Hold (Watching)' };
  }
  if (normalized === 'plan to watch' || normalized === '6') {
    return { status: 'plan_to_watch', tags: [], label: 'Plan to Watch' };
  }
  return null;
}

const MAX_MAL_FILE_BYTES = 10 * 1024 * 1024;
const MAX_DECOMPRESSED_MAL_BYTES = 25 * 1024 * 1024;

async function readXmlFileText(file: File): Promise<string> {
  if (file.size > MAX_MAL_FILE_BYTES) {
    throw new Error('File is too large. Maximum allowed size is 10 MB.');
  }
  if (file.name.toLowerCase().endsWith('.gz')) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error(
        'This browser cannot decompress .xml.gz files. Please upload an uncompressed .xml file.',
      );
    }
    const decompressedStream = file.stream().pipeThrough(new DecompressionStream('gzip'));
    const reader = decompressedStream.getReader();
    const decoder = new TextDecoder();
    let totalBytes = 0;
    let text = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_DECOMPRESSED_MAL_BYTES) {
          await reader.cancel();
          throw new Error('Decompressed XML exceeds the 25 MB safety limit.');
        }
        text += decoder.decode(value, { stream: true });
      }
    }
    text += decoder.decode();
    return text;
  }
  return await file.text();
}

function parseMalXml(xmlText: string): ParsedMalPreviewRow[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    throw new Error('Invalid XML file. Please export your list again from MyAnimeList.');
  }

  const animeNodes = Array.from(doc.querySelectorAll('anime'));
  const rows: ParsedMalPreviewRow[] = [];

  for (const node of animeNodes) {
    const malIdText = node.querySelector('series_animedb_id')?.textContent?.trim() ?? '';
    const mal_id = Number.parseInt(malIdText, 10);
    if (!Number.isInteger(mal_id) || mal_id <= 0) continue;

    const rawStatus = node.querySelector('my_status')?.textContent?.trim() ?? '';
    const mapped = mapMalStatus(rawStatus);
    if (!mapped) continue;

    const title = node.querySelector('series_title')?.textContent?.trim() || `Anime #${mal_id}`;
    const scoreText = node.querySelector('my_score')?.textContent?.trim() ?? '0';
    const parsedScore = Number.parseInt(scoreText, 10);
    const rating = parsedScore >= 1 && parsedScore <= 10 ? parsedScore : null;

    rows.push({
      mal_id,
      status: mapped.status,
      rating,
      tags: mapped.tags,
      title,
      rawStatus: mapped.label,
    });
  }

  return rows;
}

function SectionHeading({ label, barColor }: { label: string; barColor: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="h-4 w-1 rounded-full"
        style={{ backgroundColor: barColor }}
      />
      <h2
        className="text-xs font-bold tracking-[0.12em] uppercase"
        style={{ color: barColor }}
      >
        {label}
      </h2>
    </div>
  );
}

export function SettingsClient({
  initialData,
  usernameOverride,
  onOpenEditProfile,
  onDataDeleted,
}: {
  initialData: SettingsInitialData;
  embedded?: boolean;
  usernameOverride?: string;
  onOpenEditProfile?: () => void;
  onDataDeleted?: () => void;
}) {
  const router = useRouter();
  const { user, clearLocalUserData } = useLibrary();
  const { showToast } = useToast();
  const [supabase] = useState(() => createClient());

  const emailId = useId();
  const usernameId = useId();
  const newPassId = useId();
  const confirmPassId = useId();
  const tzInputId = useId();
  const tzListId = useId();
  const malInputRef = useRef<HTMLInputElement>(null);

  const displayedUsername = usernameOverride ?? initialData.username;

  // Password state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Timezone state
  const availableTimezones = useMemo(() => getAvailableTimezones(), []);
  const [timezone, setTimezone] = useState(() => initialData.timezone || getBrowserTimezone());
  const [savingTimezone, setSavingTimezone] = useState(false);
  const [timezoneError, setTimezoneError] = useState<string | null>(null);
  const [localTimePreview, setLocalTimePreview] = useState('--:--');

  useEffect(() => {
    const update = () => setLocalTimePreview(formatLocalTimeNow(timezone));
    const init = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 15_000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(timer);
    };
  }, [timezone]);

  // Telegram & Notification preferences state
  const [tgLink, setTgLink] = useState<TelegramLinkState | null>(
    () => initialData.telegram ?? null,
  );
  const isTelegramConnected = Boolean(tgLink?.connected);
  const isTelegramBlocked = Boolean(tgLink && !tgLink.connected && tgLink.send_enabled === false);
  const [deepLink, setDeepLink] = useState<string | null>(null);
  const [tgError, setTgError] = useState<string | null>(null);
  const [tgAction, setTgAction] = useState<'connect' | 'test' | 'disconnect' | null>(null);
  const tgBusy = tgAction !== null;

  const [prefs, setPrefs] = useState<NotificationPrefs>(() => ({
    notify_new_episode: initialData.notifications?.notify_new_episode ?? !initialData.isAdmin,
    notify_final_episode: initialData.notifications?.notify_final_episode ?? !initialData.isAdmin,
    notify_sequel: initialData.notifications?.notify_sequel ?? !initialData.isAdmin,
    notify_dub: initialData.notifications?.notify_dub ?? !initialData.isAdmin,
    notify_ptw_monthly: initialData.notifications?.notify_ptw_monthly ?? !initialData.isAdmin,
  }));
  const [savingPrefKey, setSavingPrefKey] = useState<keyof NotificationPrefs | null>(null);

  useEffect(() => {
    if (!deepLink || !user || tgLink?.connected) return;
    const interval = window.setInterval(async () => {
      const res = await getTelegramStatusAction();
      if (res.telegram?.connected) {
        setTgLink(res.telegram);
        setDeepLink(null);
        router.refresh();
        showToast('Telegram connected!', 'success');
      }
    }, 3000);
    return () => window.clearInterval(interval);
  }, [deepLink, user, tgLink?.connected, router, showToast]);

  // MAL Import & Export state
  const [lastImport, setLastImport] = useState<LastImportResult | null>(
    initialData.lastImportResult ?? null,
  );
  const [importBusy, setImportBusy] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null);

  // Danger zone modals
  const [deleteModalMode, setDeleteModalMode] = useState<'data' | 'account' | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const passwordValid = newPassword.length >= 8 && newPassword === confirmPassword;

  const handleUpdatePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }

    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPassword(false);

    if (error) {
      setPasswordError(error.message);
      return;
    }
    setNewPassword('');
    setConfirmPassword('');
    showToast('Password updated', 'success');
  };

  const handleSaveTimezone = async (e: FormEvent) => {
    e.preventDefault();
    setTimezoneError(null);
    setSavingTimezone(true);
    const res = await updateTimezoneAction(timezone);
    setSavingTimezone(false);
    if (res.error) {
      setTimezoneError(res.error);
      return;
    }
    showToast('Timezone saved', 'success');
  };

  const handleTogglePref = async (key: keyof NotificationPrefs) => {
    if (!isTelegramConnected || savingPrefKey) return;
    const prev = prefs;
    const next: NotificationPrefs = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setSavingPrefKey(key);
    const res = await updateNotificationPrefsAction(next);
    setSavingPrefKey(null);
    if (res.error) {
      setPrefs(prev);
      showToast(res.error, 'error');
    }
  };

  const handleConnectTelegram = async () => {
    if (tgBusy) return;
    setTgAction('connect');
    setTgError(null);

    // Open synchronously inside the click gesture so popup blockers don't block it
    const popup = window.open('about:blank', '_blank');
    if (popup) {
      try {
        popup.opener = null;
      } catch {
        // Ignore opener assignment restriction
      }
    }

    try {
      const res = await createTelegramLinkAction();
      if (res.error) {
        if (popup && !popup.closed) popup.close();
        setTgError(res.error);
        showToast(res.error, 'error');
        return;
      }
      if (res.deepLink) {
        setDeepLink(res.deepLink);
        if (popup && !popup.closed) {
          popup.location.href = res.deepLink;
        } else {
          // If the browser blocked the new tab, redirect directly in the current tab
          window.location.assign(res.deepLink);
        }
      } else if (popup && !popup.closed) {
        popup.close();
      }
    } catch {
      if (popup && !popup.closed) popup.close();
      const msg = 'Could not start Telegram connection. Please try again.';
      setTgError(msg);
      showToast(msg, 'error');
    } finally {
      setTgAction(null);
    }
  };

  const handleDisconnectTelegram = async () => {
    if (tgBusy) return;
    setTgAction('disconnect');
    const res = await disconnectTelegramAction();
    setTgAction(null);
    if (res.error) {
      showToast(res.error, 'error');
    } else {
      setTgLink(null);
      setDeepLink(null);
      router.refresh();
      showToast('Telegram disconnected', 'info');
    }
  };

  const handleTestTelegram = async () => {
    if (tgBusy) return;
    setTgAction('test');
    const res = await sendTelegramTestAction();
    setTgAction(null);
    if (res.error) showToast(res.error, 'error');
    else showToast('Test message sent to Telegram!', 'success');
  };

  const processMalFile = async (file: File) => {
    setImportError(null);
    setImportBusy(true);
    setImportProgress('Reading file...');
    try {
      const xmlText = await readXmlFileText(file);
      const parsed = parseMalXml(xmlText);
      if (parsed.length === 0) {
        setImportError('No valid anime entries found in that MAL export.');
        setImportBusy(false);
        setImportProgress('');
        return;
      }

      let added = 0;
      let updated = 0;
      let skipped = 0;
      const chunkSize = 50;

      for (let i = 0; i < parsed.length; i += chunkSize) {
        const chunk = parsed.slice(i, i + chunkSize).map((r) => ({
          mal_id: r.mal_id,
          status: r.status,
          rating: r.rating,
          tags: r.tags,
        }));
        setImportProgress(
          `Importing ${Math.min(i + chunkSize, parsed.length)} of ${parsed.length}...`,
        );
        const res = await importMalBatchAction(chunk);
        if (res.error) {
          throw new Error(res.error);
        }
        added += res.added ?? 0;
        updated += res.updated ?? 0;
        skipped += (res.skipped ?? 0) + (res.unmatched ?? 0);
      }

      const summary: LastImportResult = { added, updated, skipped };
      setLastImport(summary);
      await saveLastImportResultAction(summary);
      showToast(`Imported ${added + updated} entries from MyAnimeList`, 'success');
      router.refresh();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not import MAL file.');
    } finally {
      setImportBusy(false);
      setImportProgress('');
    }
  };

  const handleMalFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void processMalFile(file);
  };

  const handleMalDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (importBusy) return;
    const file = e.dataTransfer.files?.[0];
    if (file) void processMalFile(file);
  };

  const handleExport = async (format: 'json' | 'csv') => {
    setExporting(format);
    const res = await exportUserDataAction(format);
    setExporting(null);
    if (res.error || !res.content || !res.filename || !res.mime) {
      showToast(res.error || 'Export failed', 'error');
      return;
    }
    const blob = new Blob([res.content], { type: res.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleConfirmDelete = async (confirmationText: string) => {
    if (!deleteModalMode) return;
    setDeleteError(null);
    setDeleteBusy(true);

    if (deleteModalMode === 'data') {
      const res = await deleteUserDataAction(confirmationText);
      setDeleteBusy(false);
      if (res.error) {
        setDeleteError(res.error);
        return;
      }
      clearLocalUserData();
      setTgLink(null);
      setDeepLink(null);
      setLastImport(null);
      const defaultOn = !initialData.isAdmin;
      setPrefs({
        notify_new_episode: defaultOn,
        notify_final_episode: defaultOn,
        notify_sequel: defaultOn,
        notify_dub: defaultOn,
        notify_ptw_monthly: defaultOn,
      });
      setDeleteModalMode(null);
      showToast('Your library, follows, and notification data have been deleted.', 'info');
      onDataDeleted?.();
      router.refresh();
      return;
    }

    const res = await deleteUserAccountAction(confirmationText);
    setDeleteBusy(false);
    if (res.error) {
      setDeleteError(res.error);
      return;
    }
    clearLocalUserData();
    setDeleteModalMode(null);
    showToast('Your account has been permanently deleted.', 'info');
    router.replace('/');
    router.refresh();
  };

  return (
    <div className="space-y-7">
      {/* 1. ACCOUNT */}
      <section className="space-y-3">
        <SectionHeading label="Account" barColor="#c4b5fd" />

        <div className="grid grid-cols-1 gap-6 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6 lg:grid-cols-2">
          {/* Left: Sign-in details */}
          <div className="space-y-4">
            <h3 className="text-base font-bold text-[#f2f0fa]">Sign-in details</h3>

            <div className="space-y-1.5">
              <label htmlFor={emailId} className="block text-xs font-semibold text-[#a9a5c4]">
                Email
              </label>
              <input
                id={emailId}
                type="email"
                readOnly
                value={initialData.email}
                className="h-11 w-full rounded-[12px] border border-[#26233b] bg-[#0b0a10] px-3.5 text-sm text-[#f2f0fa]/85 outline-none cursor-default"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor={usernameId} className="block text-xs font-semibold text-[#a9a5c4]">
                Username
              </label>
              <input
                id={usernameId}
                type="text"
                readOnly
                value={displayedUsername}
                className="h-11 w-full rounded-[12px] border border-[#26233b] bg-[#0b0a10] px-3.5 text-sm text-[#f2f0fa]/85 outline-none cursor-default"
              />
            </div>

            <p className="text-xs text-[#a9a5c4]">
              To change your username or avatar, use{' '}
              <button
                type="button"
                onClick={onOpenEditProfile}
                className="font-semibold text-[#c4b5fd] underline underline-offset-2 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
              >
                Edit profile
              </button>
              .
            </p>
          </div>

          {/* Right: Change password */}
          <form onSubmit={handleUpdatePassword} className="space-y-4">
            <h3 className="text-base font-bold text-[#f2f0fa]">Change password</h3>

            <div className="space-y-1.5">
              <label htmlFor={newPassId} className="block text-xs font-semibold text-[#a9a5c4]">
                New password
              </label>
              <input
                id={newPassId}
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (passwordError) setPasswordError(null);
                }}
                placeholder="At least 8 characters"
                className="h-11 w-full rounded-[12px] border border-[#26233b] bg-[#0b0a10] px-3.5 text-sm text-[#f2f0fa] placeholder:text-[#a9a5c4]/60 outline-none focus:border-[#a855f7]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={confirmPassId}
                className="block text-xs font-semibold text-[#a9a5c4]"
              >
                Confirm new password
              </label>
              <input
                id={confirmPassId}
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (passwordError) setPasswordError(null);
                }}
                placeholder="Repeat the new password"
                className="h-11 w-full rounded-[12px] border border-[#26233b] bg-[#0b0a10] px-3.5 text-sm text-[#f2f0fa] placeholder:text-[#a9a5c4]/60 outline-none focus:border-[#a855f7]"
              />
            </div>

            {passwordError && (
              <p role="alert" className="text-xs font-medium text-[#fca5a5]">
                {passwordError}
              </p>
            )}

            <button
              type="submit"
              disabled={!passwordValid || savingPassword}
              className="h-11 rounded-[12px] bg-[linear-gradient(135deg,#a855f7,#7c3aed)] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            >
              {savingPassword ? 'Updating...' : 'Update password'}
            </button>
          </form>
        </div>
      </section>

      {/* 2. PREFERENCES */}
      <section className="space-y-3">
        <SectionHeading label="Preferences" barColor="#93c5fd" />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Timezone Card */}
          <form
            onSubmit={handleSaveTimezone}
            className="flex flex-col justify-between space-y-4 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6"
          >
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#f2f0fa]">Timezone</h3>
                <p className="mt-1 text-xs text-[#a9a5c4]">
                  Used by Home and Calendar to show airing times in your local time.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor={tzInputId} className="block text-xs font-semibold text-[#f2f0fa]">
                  Your timezone
                </label>
                <input
                  id={tzInputId}
                  list={tzListId}
                  type="text"
                  value={timezone}
                  onChange={(e) => {
                    setTimezone(e.target.value);
                    if (timezoneError) setTimezoneError(null);
                  }}
                  placeholder="Search, e.g. Asia/Tokyo"
                  className="h-11 w-full rounded-[12px] border border-[#26233b] bg-[#0b0a10] px-3.5 text-sm text-[#f2f0fa] placeholder:text-[#a9a5c4]/60 outline-none focus:border-[#a855f7]"
                />
                <datalist id={tzListId}>
                  {availableTimezones.map((tz) => (
                    <option key={tz} value={tz} />
                  ))}
                </datalist>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setTimezone(getBrowserTimezone());
                    setTimezoneError(null);
                  }}
                  className="h-10 rounded-[12px] border border-[#26233b] bg-[#1a1826] px-4 text-xs font-semibold text-[#f2f0fa] transition-colors hover:border-[#3a2a63] cursor-pointer"
                >
                  Detect my timezone
                </button>
                <span className="text-xs text-[#a9a5c4] tabular-nums">
                  Local time now: {localTimePreview}
                </span>
              </div>

              {timezoneError && (
                <p role="alert" className="text-xs font-medium text-[#fca5a5]">
                  {timezoneError}
                </p>
              )}
            </div>

            <div>
              <button
                type="submit"
                disabled={savingTimezone || !timezone.trim()}
                className="h-11 rounded-[12px] bg-[linear-gradient(135deg,#a855f7,#7c3aed)] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-45 cursor-pointer"
              >
                {savingTimezone ? 'Saving...' : 'Save timezone'}
              </button>
            </div>
          </form>

          {/* Notifications Card */}
          <div className="flex flex-col justify-between space-y-4 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#f2f0fa]">Notifications</h3>
                  <p className="mt-1 text-xs text-[#a9a5c4]">Alerts are sent through Telegram.</p>
                </div>
                <span
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold',
                    isTelegramConnected
                      ? 'border-[#34d399]/40 bg-[#34d399]/10 text-[#34d399]'
                      : isTelegramBlocked
                        ? 'border-[#fbbf24]/40 bg-[#fbbf24]/10 text-[#fbbf24]'
                        : 'border-[#26233b] bg-[#0b0a10] text-[#a9a5c4]',
                  )}
                >
                  {isTelegramConnected ? 'Connected' : isTelegramBlocked ? 'Reconnect' : 'Not connected'}
                </span>
              </div>

              <div className="divide-y divide-[#26233b]">
                {(
                  [
                    { key: 'notify_new_episode', label: 'New episode released' },
                    { key: 'notify_final_episode', label: 'Final episode released' },
                    { key: 'notify_sequel', label: 'Sequel or new season announced' },
                    { key: 'notify_dub', label: 'English dub available' },
                    { key: 'notify_ptw_monthly', label: 'Plan to Watch monthly reminder' },
                  ] as const
                ).map((item) => {
                  const checked = prefs[item.key];
                  return (
                    <label
                      key={item.key}
                      className={cn(
                        'flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1',
                        !isTelegramConnected ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
                      )}
                    >
                      <span className="text-sm text-[#f2f0fa]">{item.label}</span>
                      <input
                        type="checkbox"
                        role="switch"
                        aria-checked={checked}
                        disabled={!isTelegramConnected || savingPrefKey === item.key}
                        checked={checked}
                        onChange={() => void handleTogglePref(item.key)}
                        className="h-4 w-4 rounded accent-[#a855f7] disabled:cursor-not-allowed"
                      />
                    </label>
                  );
                })}
              </div>
            </div>

            {!isTelegramConnected ? (
              <div className="space-y-2 pt-1">
                {isTelegramBlocked && (
                  <p className="text-xs text-[#fbbf24]">
                    The bot was blocked or the chat was deleted. Reconnect to resume alerts.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={tgBusy}
                    onClick={() => void handleConnectTelegram()}
                    className="inline-flex h-11 items-center gap-2 rounded-[12px] bg-[linear-gradient(135deg,#a855f7,#7c3aed)] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {tgAction === 'connect' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    <span>
                      {tgAction === 'connect'
                        ? 'Connecting...'
                        : isTelegramBlocked
                          ? 'Reconnect Telegram'
                          : 'Connect Telegram'}
                    </span>
                    {tgAction !== 'connect' && <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                  {deepLink ? (
                    <span className="flex flex-wrap items-center gap-2 text-xs text-[#a9a5c4]">
                      <span>Open Telegram and tap Start to finish.</span>
                      <a
                        href={deepLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#c084fc] underline underline-offset-2 hover:text-[#e9d5ff]"
                      >
                        <span>Open Telegram</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </span>
                  ) : (
                    <span className="text-xs text-[#a9a5c4]">Connect to turn these on.</span>
                  )}
                </div>
                {tgError && (
                  <p role="alert" className="text-xs font-medium text-[#fca5a5]">
                    {tgError}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {initialData.isAdmin && (
                  <button
                    type="button"
                    disabled={tgBusy}
                    onClick={() => void handleTestTelegram()}
                    className="inline-flex h-10 items-center gap-2 rounded-[12px] border border-[#3a2a63] bg-[#1a1826] px-4 text-xs font-semibold text-[#f2f0fa] hover:border-[#a855f7] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {tgAction === 'test' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    <span>{tgAction === 'test' ? 'Sending...' : 'Send test alert'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={tgBusy}
                  onClick={() => void handleDisconnectTelegram()}
                  className="inline-flex h-10 items-center gap-2 rounded-[12px] border border-[#7f2a2a] px-4 text-xs font-semibold text-[#fca5a5] hover:bg-[#1a1114] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  {tgAction === 'disconnect' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  <span>{tgAction === 'disconnect' ? 'Disconnecting...' : 'Disconnect'}</span>
                </button>
                <span className="text-xs text-[#a9a5c4]">
                  {tgLink?.bot_env === 'dev'
                    ? 'Developer bot · Telegram Active'
                    : initialData.isAdmin
                      ? 'Animyx bot · Telegram Active (Reconnect to switch to Developer bot)'
                      : 'Animyx bot · Telegram Active'}
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. YOUR DATA */}
      <section className="space-y-3">
        <SectionHeading label="Your data" barColor="#6ee7b7" />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Import from MyAnimeList */}
          <div className="space-y-4 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
            <div>
              <h3 className="text-base font-bold text-[#f2f0fa]">Import from MyAnimeList</h3>
              <p className="mt-1 text-xs text-[#a9a5c4]">
                Upload your MyAnimeList XML export to add or update your library entries.
              </p>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleMalDrop}
              className={cn(
                'flex flex-col items-center justify-center rounded-[14px] border border-dashed px-4 py-6 text-center transition-colors',
                dragActive
                  ? 'border-[#a855f7] bg-[#a855f7]/10'
                  : 'border-[#3a2a63] bg-[#0b0a10]',
              )}
            >
              <input
                ref={malInputRef}
                type="file"
                accept=".xml,.xml.gz,.gz"
                onChange={handleMalFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={importBusy}
                onClick={() => malInputRef.current?.click()}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#f2f0fa] hover:text-[#c4b5fd] disabled:opacity-50 cursor-pointer"
              >
                <FileUp className="h-4 w-4 text-[#a855f7]" aria-hidden="true" />
                <span>
                  {importBusy
                    ? importProgress || 'Importing...'
                    : 'Choose a .xml or .xml.gz file'}
                </span>
              </button>
            </div>

            {importError && (
              <p role="alert" className="text-xs font-medium text-[#fca5a5]">
                {importError}
              </p>
            )}

            <div className="rounded-[12px] border border-[#26233b] bg-[#0b0a10] p-3.5">
              <p className="text-xs font-medium text-[#a9a5c4]">Last import result</p>
              {lastImport ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs font-semibold tabular-nums">
                  <span className="text-[#34d399]">{lastImport.added} added</span>
                  <span className="text-[#60a5fa]">{lastImport.updated} updated</span>
                  <span className="text-[#fbbf24]">{lastImport.skipped} skipped</span>
                </div>
              ) : (
                <p className="mt-1 text-xs text-[#f2f0fa]">No imports yet</p>
              )}
            </div>
          </div>

          {/* Export */}
          <div className="space-y-4 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
            <div>
              <h3 className="text-base font-bold text-[#f2f0fa]">Export</h3>
              <p className="mt-1 text-xs text-[#a9a5c4]">
                Download your library and release follows, and keep a copy as a backup.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExport('json')}
                className="h-11 rounded-[12px] border border-[#26233b] bg-[#1a1826] px-5 text-sm font-semibold text-[#f2f0fa] transition-colors hover:border-[#3a2a63] disabled:opacity-50 cursor-pointer"
              >
                {exporting === 'json' ? 'Exporting...' : 'Export JSON'}
              </button>
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExport('csv')}
                className="h-11 rounded-[12px] border border-[#26233b] bg-[#1a1826] px-5 text-sm font-semibold text-[#f2f0fa] transition-colors hover:border-[#3a2a63] disabled:opacity-50 cursor-pointer"
              >
                {exporting === 'csv' ? 'Exporting...' : 'Export CSV'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. DANGER ZONE */}
      <section className="space-y-3">
        <SectionHeading label="Danger zone" barColor="#fca5a5" />

        <div className="divide-y divide-[#7f2a2a]/50 rounded-[20px] border border-[#7f2a2a] bg-[#1a1114] px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-bold text-[#f2f0fa]">Delete my data</h3>
              <p className="mt-1 text-xs text-[#a9a5c4]">
                Removes your library, follows, dub watches, Telegram link, and notification preferences. Your account stays.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteModalMode('data');
              }}
              className="h-10 shrink-0 rounded-[12px] border border-[#7f2a2a] px-4 text-xs font-semibold text-[#fca5a5] transition-colors hover:bg-[#dc2626]/15 cursor-pointer self-start sm:self-auto"
            >
              Delete my data
            </button>
          </div>

          <div className="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-bold text-[#f2f0fa]">Delete account</h3>
              <p className="mt-1 text-xs text-[#a9a5c4]">
                {initialData.isAdmin
                  ? 'Account deletion is disabled for admin accounts.'
                  : 'Permanently removes your account and everything in it.'}
              </p>
            </div>
            <button
              type="button"
              disabled={initialData.isAdmin}
              onClick={() => {
                if (initialData.isAdmin) return;
                setDeleteError(null);
                setDeleteModalMode('account');
              }}
              className="h-10 shrink-0 rounded-[12px] bg-[#dc2626] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed self-start sm:self-auto"
            >
              Delete account
            </button>
          </div>
        </div>
      </section>

      <DeleteConfirmModal
        open={deleteModalMode !== null}
        mode={deleteModalMode ?? 'data'}
        busy={deleteBusy}
        error={deleteError}
        onClose={() => {
          if (!deleteBusy) setDeleteModalMode(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
