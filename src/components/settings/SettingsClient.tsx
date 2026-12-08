'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  Download,
  FileUp,
  Globe,
  KeyRound,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useToast } from '@/components/ui/Toast';
import { createClient } from '@/lib/supabase/client';
import { updateUsernameAction } from '@/lib/actions/profile';
import {
  deleteUserAccountAction,
  deleteUserDataAction,
  exportUserDataAction,
  importMalBatchAction,
  type MalImportRowInput,
  updateTimezoneAction,
} from '@/lib/actions/settings';
import { TelegramCard, type TelegramLinkState } from './TelegramCard';

export interface SettingsInitialData {
  email: string;
  username: string;
  timezone: string | null;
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
    // Fallback below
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

function mapMalStatus(raw: string): { status: MalImportRowInput['status']; tags: string[]; label: string } | null {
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
  if (normalized === 'dropped' || normalized === '4') {
    return { status: 'dropped', tags: [], label: 'Dropped' };
  }
  if (normalized === 'plan to watch' || normalized === '6') {
    return { status: 'plan_to_watch', tags: [], label: 'Plan to Watch' };
  }
  return null;
}

async function readXmlFileText(file: File): Promise<string> {
  if (file.name.toLowerCase().endsWith('.gz')) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('This browser cannot decompress .xml.gz files. Please upload an uncompressed .xml file.');
    }
    const decompressedStream = file.stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(decompressedStream).text();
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
    const episodesText = node.querySelector('my_watched_episodes')?.textContent?.trim() ?? '0';
    const progress = Math.max(0, Number.parseInt(episodesText, 10) || 0);
    const scoreText = node.querySelector('my_score')?.textContent?.trim() ?? '0';
    const parsedScore = Number.parseInt(scoreText, 10);
    const rating = parsedScore >= 1 && parsedScore <= 10 ? parsedScore : null;

    rows.push({
      mal_id,
      status: mapped.status,
      progress,
      rating,
      tags: mapped.tags,
      title,
      rawStatus: mapped.label,
    });
  }

  return rows;
}

export function SettingsClient({ initialData }: { initialData: SettingsInitialData }) {
  const router = useRouter();
  const { signOut } = useLibrary();
  const { showToast } = useToast();
  const [supabase] = useState(() => createClient());

  // 1. Account state
  const [username, setUsername] = useState(initialData.username);
  const [savingUsername, setSavingUsername] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // 2. Timezone state
  const allTimezones = useMemo(() => getAvailableTimezones(), []);
  const defaultTz = useMemo(
    () => initialData.timezone || getBrowserTimezone(),
    [initialData.timezone]
  );
  const [timezone, setTimezone] = useState(defaultTz);
  const [tzQuery, setTzQuery] = useState('');
  const [savingTz, setSavingTz] = useState(false);

  const filteredTimezones = useMemo(() => {
    const q = tzQuery.trim().toLowerCase();
    const matches = q
      ? allTimezones.filter((tz) => tz.toLowerCase().includes(q))
      : allTimezones;
    if (timezone && !matches.includes(timezone)) {
      return [timezone, ...matches].slice(0, 80);
    }
    return matches.slice(0, 80);
  }, [allTimezones, tzQuery, timezone]);

  // 4. MAL Import state
  const [parsedRows, setParsedRows] = useState<ParsedMalPreviewRow[] | null>(null);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ done: 0, total: 0 });
  const [importSummary, setImportSummary] = useState<{
    added: number;
    updated: number;
    skipped: number;
    unmatched: number;
  } | null>(null);

  // 5. Export state
  const [exportingFormat, setExportingFormat] = useState<'json' | 'csv' | null>(null);

  // 6. Danger zone modal state
  const [dangerModal, setDangerModal] = useState<'data' | 'account' | null>(null);
  const [confirmInput, setConfirmInput] = useState('');
  const [dangerBusy, setDangerBusy] = useState(false);

  const statusCounts = useMemo(() => {
    const counts = {
      watching: 0,
      completed: 0,
      plan_to_watch: 0,
      dropped: 0,
      onHold: 0,
    };
    if (!parsedRows) return counts;
    for (const r of parsedRows) {
      counts[r.status] += 1;
      if (r.tags.includes('on-hold')) counts.onHold += 1;
    }
    return counts;
  }, [parsedRows]);

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = username.trim();
    if (!trimmed) {
      showToast('Username cannot be empty', 'error');
      return;
    }
    setSavingUsername(true);
    const res = await updateUsernameAction(trimmed);
    setSavingUsername(false);
    if (res.error) {
      showToast(res.error, 'error');
    } else {
      setUsername(res.username ?? trimmed);
      showToast('Username updated', 'success');
      router.refresh();
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast('Password must be at least 6 characters', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Passwords do not match', 'error');
      return;
    }
    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPassword(false);
    if (error) {
      showToast(error.message, 'error');
      return;
    }
    setNewPassword('');
    setConfirmPassword('');
    showToast('Password updated', 'success');
  };

  const handleSaveTimezone = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTz(true);
    const res = await updateTimezoneAction(timezone);
    setSavingTz(false);
    if (res.error) {
      showToast(res.error, 'error');
    } else {
      showToast('Timezone saved', 'success');
      router.refresh();
    }
  };

  const handleMalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportSummary(null);
    setImportProgress({ done: 0, total: 0 });
    try {
      const xmlText = await readXmlFileText(file);
      const rows = parseMalXml(xmlText);
      if (rows.length === 0) {
        showToast('No anime entries found in that export file', 'error');
        setParsedRows(null);
        return;
      }
      setImportFileName(file.name);
      setParsedRows(rows);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to read MAL export', 'error');
      setParsedRows(null);
    }
  };

  const handleRunMalImport = async () => {
    if (!parsedRows || parsedRows.length === 0) return;
    setImporting(true);
    setImportSummary(null);
    const batchSize = 100;
    const total = parsedRows.length;
    setImportProgress({ done: 0, total });

    let added = 0;
    let updated = 0;
    let skipped = 0;
    let unmatched = 0;

    for (let i = 0; i < total; i += batchSize) {
      const chunk = parsedRows.slice(i, i + batchSize).map((r) => ({
        mal_id: r.mal_id,
        status: r.status,
        progress: r.progress,
        rating: r.rating,
        tags: r.tags,
      }));
      const res = await importMalBatchAction(chunk);
      if (res.error) {
        setImporting(false);
        showToast(res.error, 'error');
        return;
      }
      added += res.added ?? 0;
      updated += res.updated ?? 0;
      skipped += res.skipped ?? 0;
      unmatched += res.unmatched ?? 0;
      setImportProgress({ done: Math.min(i + chunk.length, total), total });
    }

    setImporting(false);
    setImportSummary({ added, updated, skipped, unmatched });
    showToast(
      `Imported MAL list: ${added} added, ${updated} updated, ${skipped} skipped${unmatched ? `, ${unmatched} unmatched` : ''}`,
      'success',
    );
    router.refresh();
  };

  const handleExport = async (format: 'json' | 'csv') => {
    setExportingFormat(format);
    const res = await exportUserDataAction(format);
    setExportingFormat(null);
    if (res.error || !res.content || !res.filename || !res.mime) {
      showToast(res.error || 'Failed to export data', 'error');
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
    showToast(`Downloaded ${res.filename}`, 'success');
  };

  const handleConfirmDanger = async () => {
    if (confirmInput.trim() !== 'DELETE' || !dangerModal) return;
    setDangerBusy(true);
    if (dangerModal === 'data') {
      const res = await deleteUserDataAction(confirmInput.trim());
      setDangerBusy(false);
      if (res.error) {
        showToast(res.error, 'error');
        return;
      }
      setDangerModal(null);
      setConfirmInput('');
      showToast('All tracking data deleted', 'info');
      router.refresh();
      return;
    }

    const res = await deleteUserAccountAction(confirmInput.trim());
    setDangerBusy(false);
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    setDangerModal(null);
    setConfirmInput('');
    await signOut();
    router.push('/');
    router.refresh();
  };

  const progressPct =
    importProgress.total > 0
      ? Math.round((importProgress.done / importProgress.total) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <div>
        <h1 className="font-heading text-2xl font-bold text-text sm:text-3xl">Settings</h1>
        <p className="mt-1 text-sm text-muted">
          Manage your account, timezone, alerts, and library data.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        {/* Left Column: Account + Timezone */}
        <div className="space-y-6">
          {/* 1. Account */}
          <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <User className="h-5 w-5 text-accent" />
          <h2 className="font-heading text-lg font-semibold text-text">Account</h2>
        </div>

        <form onSubmit={handleSaveUsername} className="mt-4 space-y-4">
          <div>
            <label htmlFor="settings-email" className="block text-xs font-medium text-muted">
              Email
            </label>
            <input
              id="settings-email"
              type="email"
              value={initialData.email}
              readOnly
              className="mt-1.5 w-full min-h-11 rounded-xl border border-border bg-bg/70 px-3.5 text-sm text-muted focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="settings-username" className="block text-xs font-medium text-muted">
              Username
            </label>
            <div className="mt-1.5 flex flex-col gap-2.5 sm:flex-row">
              <input
                id="settings-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={32}
                placeholder="Your display name"
                className="min-h-11 flex-1 rounded-xl border border-border bg-elevated px-3.5 text-sm text-text placeholder:text-muted/60 focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingUsername}
                className="accent-gradient inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
              >
                {savingUsername ? 'Saving...' : 'Save username'}
              </button>
            </div>
          </div>
        </form>

        <form onSubmit={handleChangePassword} className="mt-6 border-t border-border pt-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-text">
            <KeyRound className="h-4 w-4 text-accent" />
            <span>Change password</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 6 chars)"
              autoComplete="new-password"
              className="min-h-11 rounded-xl border border-border bg-elevated px-3.5 text-sm text-text placeholder:text-muted/60 focus:border-accent focus:outline-none"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              autoComplete="new-password"
              className="min-h-11 rounded-xl border border-border bg-elevated px-3.5 text-sm text-text placeholder:text-muted/60 focus:border-accent focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingPassword || !newPassword}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-elevated px-4 text-sm font-medium text-text transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-50"
          >
            {savingPassword ? 'Updating...' : 'Update password'}
          </button>
        </form>
      </section>

      {/* 2. Timezone */}
      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <Globe className="h-5 w-5 text-accent" />
          <div>
            <h2 className="font-heading text-lg font-semibold text-text">Timezone</h2>
            <p className="text-sm text-muted">
              Used by your airing Calendar to display release times in your local time.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveTimezone} className="mt-4 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={tzQuery}
              onChange={(e) => setTzQuery(e.target.value)}
              placeholder="Search IANA timezone (e.g. America/New_York, Asia/Tokyo)"
              className="min-h-11 w-full rounded-xl border border-border bg-elevated pl-10 pr-3.5 text-sm text-text placeholder:text-muted/60 focus:border-accent focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <select
              aria-label="Select timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="min-h-11 flex-1 rounded-xl border border-border bg-elevated px-3.5 text-sm text-text focus:border-accent focus:outline-none"
            >
              {filteredTimezones.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={savingTz}
              className="accent-gradient inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
            >
              {savingTz ? 'Saving...' : 'Save timezone'}
            </button>
          </div>
        </form>
      </section>
        </div>

        {/* Right Column: Telegram + Import + Export + Danger Zone */}
        <div className="space-y-6">
          <TelegramCard initialTelegram={initialData.telegram ?? null} />

          {/* 3. Import from MyAnimeList */}
          <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <FileUp className="h-5 w-5 text-accent" />
          <div>
            <h2 className="font-heading text-lg font-semibold text-text">
              Import from MyAnimeList
            </h2>
            <p className="text-sm text-muted">
              Upload a MAL XML export (`.xml` or `.xml.gz`). Existing entries with higher progress
              are preserved.
            </p>
          </div>
        </div>

        <div className="mt-4">
          <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-elevated/50 px-4 py-3 text-sm font-medium text-text transition-colors hover:border-accent/60 hover:bg-elevated">
            <FileUp className="h-4 w-4 text-accent" />
            <span>{importFileName ? `Selected: ${importFileName}` : 'Choose .xml or .xml.gz file'}</span>
            <input
              type="file"
              accept=".xml,.gz,.xml.gz,application/xml,text/xml,application/gzip"
              onChange={handleMalFileChange}
              className="hidden"
            />
          </label>
        </div>

        {parsedRows && (
          <div className="mt-4 space-y-4 rounded-xl border border-border bg-elevated/40 p-4">
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-status-watching/15 px-3 py-1 font-medium text-status-watching">
                Watching: {statusCounts.watching}
              </span>
              <span className="rounded-full bg-status-completed/15 px-3 py-1 font-medium text-status-completed">
                Completed: {statusCounts.completed}
              </span>
              <span className="rounded-full bg-status-plan/15 px-3 py-1 font-medium text-status-plan">
                Plan to Watch: {statusCounts.plan_to_watch}
              </span>
              <span className="rounded-full bg-status-dropped/15 px-3 py-1 font-medium text-status-dropped">
                Dropped: {statusCounts.dropped}
              </span>
              {statusCounts.onHold > 0 && (
                <span className="rounded-full border border-border bg-bg px-3 py-1 font-medium text-muted">
                  Includes {statusCounts.onHold} On-Hold (tagged &ldquo;on-hold&rdquo;)
                </span>
              )}
            </div>

            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-bg/80 text-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">Title (first 10)</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Ep</th>
                    <th className="px-3 py-2 font-medium">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {parsedRows.slice(0, 10).map((row) => (
                    <tr key={row.mal_id} className="text-text">
                      <td className="max-w-[260px] truncate px-3 py-2">{row.title}</td>
                      <td className="px-3 py-2 text-muted">{row.rawStatus}</td>
                      <td className="px-3 py-2">{row.progress}</td>
                      <td className="px-3 py-2">{row.rating ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {importing && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-muted">
                  <span>Importing batches...</span>
                  <span>
                    {importProgress.done} / {importProgress.total} ({progressPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-bg">
                  <div
                    className="accent-gradient h-full transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}

            {importSummary && (
              <div className="flex items-center gap-2 rounded-xl border border-status-completed/30 bg-status-completed/10 px-3.5 py-2.5 text-xs text-status-completed">
                <Check className="h-4 w-4 shrink-0" />
                <span>
                  Import complete: {importSummary.added} added, {importSummary.updated} updated,{' '}
                  {importSummary.skipped} skipped
                  {importSummary.unmatched > 0 ? `, ${importSummary.unmatched} unmatched on AniList` : ''}.
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleRunMalImport}
              disabled={importing}
              className="accent-gradient inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
            >
              {importing ? 'Importing...' : `Import ${parsedRows.length} entries`}
            </button>
          </div>
        )}
      </section>

      {/* 5. Export */}
      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <Download className="h-5 w-5 text-accent" />
          <div>
            <h2 className="font-heading text-lg font-semibold text-text">Export</h2>
            <p className="text-sm text-muted">
              Download your library, release follows, and custom lists as JSON or CSV.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => handleExport('json')}
            disabled={exportingFormat !== null}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-elevated px-4 py-2 text-sm font-medium text-text transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {exportingFormat === 'json' ? 'Exporting JSON...' : 'Export JSON'}
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            disabled={exportingFormat !== null}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-elevated px-4 py-2 text-sm font-medium text-text transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {exportingFormat === 'csv' ? 'Exporting CSV...' : 'Export CSV'}
          </button>
        </div>
      </section>

      {/* 6. Danger zone */}
      <section className="rounded-2xl border border-status-dropped/35 bg-surface p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <AlertTriangle className="h-5 w-5 text-status-dropped" />
          <div>
            <h2 className="font-heading text-lg font-semibold text-status-dropped">Danger zone</h2>
            <p className="text-sm text-muted">
              Permanent actions that cannot be undone.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              setConfirmInput('');
              setDangerModal('data');
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-status-dropped/40 bg-status-dropped/10 px-4 py-2 text-sm font-medium text-status-dropped transition-colors hover:bg-status-dropped/20"
          >
            <Trash2 className="h-4 w-4" />
            Delete my data
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmInput('');
              setDangerModal('account');
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-status-dropped px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            <Trash2 className="h-4 w-4" />
            Delete account
          </button>
        </div>
      </section>
        </div>
      </div>

      {/* In-app Confirmation Modal */}
      {dangerModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="danger-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 text-status-dropped" />
                <h3 id="danger-modal-title" className="font-heading text-lg font-semibold text-text">
                  {dangerModal === 'data' ? 'Delete all tracking data?' : 'Delete your account?'}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setDangerModal(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-sm text-muted">
              {dangerModal === 'data'
                ? 'This will permanently delete your library, release follows, custom lists, alerts, and Telegram link. Your login account will remain.'
                : 'This will permanently delete your account and all associated library, release follow, list, alert, and Telegram data.'}
            </p>

            <div className="mt-4">
              <label htmlFor="danger-confirm-input" className="block text-xs font-medium text-muted">
                Type <span className="font-semibold text-text">DELETE</span> to confirm
              </label>
              <input
                id="danger-confirm-input"
                type="text"
                value={confirmInput}
                onChange={(e) => setConfirmInput(e.target.value)}
                placeholder="DELETE"
                className="mt-1.5 min-h-11 w-full rounded-xl border border-border bg-elevated px-3.5 text-sm text-text focus:border-status-dropped focus:outline-none"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDangerModal(null)}
                disabled={dangerBusy}
                className="inline-flex min-h-11 items-center rounded-xl border border-border bg-elevated px-4 text-sm font-medium text-text hover:bg-elevated/80"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDanger}
                disabled={dangerBusy || confirmInput.trim() !== 'DELETE'}
                className="inline-flex min-h-11 items-center rounded-xl bg-status-dropped px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {dangerBusy ? 'Deleting...' : 'Confirm delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
