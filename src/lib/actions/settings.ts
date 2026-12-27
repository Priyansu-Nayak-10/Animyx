'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchAllSupabaseRows } from '@/lib/supabase/pagination';
import { isAdminUser, type BotEnv } from '@/lib/auth/roles';
import { getAnimeByMalIds } from '@/lib/anilist/client';
import { seedWatchBaselineForImportedAnime } from '@/lib/notifications/watchState';
import { buildExportCsv } from './exportUtils';
import { animeToSnapshot } from './snapshot';
import type { LibraryStatus } from '@/components/ui/StatusBadge';

export interface MalImportRowInput {
  mal_id: number;
  status: LibraryStatus;
  rating: number | null;
  tags: string[];
}

export interface TelegramLinkState {
  connected: boolean;
  linked_at: string | null;
  send_enabled: boolean;
  bot_env?: BotEnv;
}

export interface LastImportResult {
  added: number;
  updated: number;
  skipped: number;
  importedAt?: string;
}

export interface NotificationPrefs {
  notify_new_episode: boolean;
  notify_final_episode: boolean;
  notify_sequel: boolean;
  notify_dub: boolean;
  notify_ptw_monthly: boolean;
}

export async function getSettingsInitialDataAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const [profileRes, tgRes] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'username, timezone, avatar_url, notify_new_episode, notify_final_episode, notify_sequel, notify_dub, notify_ptw_monthly, last_import_result',
      )
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('telegram_links')
      .select('linked_at, send_enabled, bot_env')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  let profileRow = profileRes.data as {
    username?: string | null;
    timezone?: string | null;
    avatar_url?: string | null;
    notify_new_episode?: boolean | null;
    notify_final_episode?: boolean | null;
    notify_sequel?: boolean | null;
    notify_dub?: boolean | null;
    notify_ptw_monthly?: boolean | null;
    last_import_result?: LastImportResult | null;
  } | null;

  if (profileRes.error) {
    const fallback = await supabase
      .from('profiles')
      .select('username, timezone, avatar_url, notify_new_episode, notify_sequel, notify_dub, last_import_result')
      .eq('id', user.id)
      .maybeSingle();
    profileRow = fallback.data as typeof profileRow;
  }

  const adminUser = isAdminUser(user);
  const defaultAlertOn = !adminUser;
  const notifyNewEp = profileRow?.notify_new_episode ?? defaultAlertOn;

  return {
    data: {
      email: user.email ?? '',
      username: (profileRow?.username as string | null) ?? '',
      timezone: (profileRow?.timezone as string | null) ?? null,
      avatarUrl: (profileRow?.avatar_url as string | null) ?? null,
      notifications: {
        notify_new_episode: notifyNewEp,
        notify_final_episode: profileRow?.notify_final_episode ?? notifyNewEp,
        notify_sequel: profileRow?.notify_sequel ?? defaultAlertOn,
        notify_dub: profileRow?.notify_dub ?? defaultAlertOn,
        notify_ptw_monthly: profileRow?.notify_ptw_monthly ?? defaultAlertOn,
      },
      lastImportResult: profileRow?.last_import_result ?? null,
      isAdmin: adminUser,
      telegram: tgRes.data
        ? {
            connected: Boolean(tgRes.data.linked_at),
            linked_at: tgRes.data.linked_at as string | null,
            send_enabled: Boolean(tgRes.data.send_enabled),
            bot_env: (tgRes.data.bot_env as BotEnv | undefined) ?? 'prod',
          }
        : null,
    },
  };
}

export async function getTelegramStatusAction(): Promise<{
  telegram?: TelegramLinkState | null;
  error?: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('telegram_links')
    .select('linked_at, send_enabled, bot_env')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) return { error: error.message };
  return {
    telegram: data
      ? {
          connected: Boolean(data.linked_at),
          linked_at: data.linked_at as string | null,
          send_enabled: Boolean(data.send_enabled),
          bot_env: (data.bot_env as BotEnv | undefined) ?? 'prod',
        }
      : null,
  };
}

export async function updateNotificationPrefsAction(prefs: NotificationPrefs) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from('profiles')
    .upsert(
      {
        id: user.id,
        notify_new_episode: Boolean(prefs.notify_new_episode),
        notify_final_episode: Boolean(prefs.notify_final_episode),
        notify_sequel: Boolean(prefs.notify_sequel),
        notify_dub: Boolean(prefs.notify_dub),
        notify_ptw_monthly: Boolean(prefs.notify_ptw_monthly),
        updated_at: nowIso,
      },
      { onConflict: 'id' },
    );

  if (error) {
    const msg = error.message.toLowerCase();
    if (error.code === '42703' || msg.includes('does not exist') || msg.includes('could not find')) {
      const { error: fallbackErr } = await supabase
        .from('profiles')
        .upsert(
          {
            id: user.id,
            notify_new_episode: Boolean(prefs.notify_new_episode),
            notify_sequel: Boolean(prefs.notify_sequel),
            notify_dub: Boolean(prefs.notify_dub),
            updated_at: nowIso,
          },
          { onConflict: 'id' },
        );
      if (fallbackErr) return { error: fallbackErr.message };
      return { notifications: prefs };
    }
    return { error: error.message };
  }
  return { notifications: prefs };
}

export async function saveLastImportResultAction(result: LastImportResult) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const payload: LastImportResult = {
    added: Math.max(0, Math.trunc(result.added)),
    updated: Math.max(0, Math.trunc(result.updated)),
    skipped: Math.max(0, Math.trunc(result.skipped)),
    importedAt: new Date().toISOString(),
  };

  const { error } = await supabase
    .from('profiles')
    .upsert(
      {
        id: user.id,
        last_import_result: payload,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );

  if (error) return { error: error.message };
  return { lastImportResult: payload };
}

export async function updateTimezoneAction(timezone: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const clean = timezone.trim();
  try {
    Intl.DateTimeFormat(undefined, { timeZone: clean });
  } catch {
    return { error: 'Invalid IANA timezone' };
  }

  const { error } = await supabase
    .from('profiles')
    .upsert({ id: user.id, timezone: clean, updated_at: new Date().toISOString() }, { onConflict: 'id' });

  if (error) return { error: error.message };
  return { timezone: clean };
}

const VALID_STATUSES = new Set<LibraryStatus>(['watching', 'completed', 'plan_to_watch']);

export async function importMalBatchAction(rows: MalImportRowInput[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 100) {
    return { error: 'Invalid batch size (1–100 rows required)' };
  }

  // Validate & normalize
  const cleanRows = rows
    .filter((r) => Number.isInteger(r.mal_id) && r.mal_id > 0 && VALID_STATUSES.has(r.status))
    .map((r) => ({
      mal_id: r.mal_id,
      status: r.status,
      rating:
        typeof r.rating === 'number' && r.rating >= 1 && r.rating <= 10
          ? Math.round(r.rating)
          : null,
      tags: Array.isArray(r.tags) ? r.tags.slice(0, 10).map((t) => String(t).trim()).filter(Boolean) : [],
    }));

  if (cleanRows.length === 0) return { added: 0, updated: 0, skipped: rows.length };

  const malIds = cleanRows.map((r) => r.mal_id);
  let matchedList;
  try {
    matchedList = await getAnimeByMalIds(malIds);
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Failed to match MAL IDs with AniList' };
  }

  const byMalId = new Map<number, (typeof matchedList)[number]>();
  for (const anime of matchedList) {
    if (anime.malId) byMalId.set(anime.malId, anime);
  }

  const matchedRows = cleanRows
    .map((row) => ({ row, anime: byMalId.get(row.mal_id) }))
    .filter((pair): pair is { row: (typeof cleanRows)[number]; anime: NonNullable<typeof pair.anime> } =>
      Boolean(pair.anime),
    );

  const unmatched = cleanRows.length - matchedRows.length;
  const anilistIds = matchedRows.map((m) => m.anime.id);

  const existingMap = new Map<number, { anilist_id: number; tags: string[] | null; studios: string[] | null }>();
  if (anilistIds.length > 0) {
    const { data: existingRows, error: fetchErr } = await supabase
      .from('library_entries')
      .select('anilist_id, tags, studios')
      .eq('user_id', user.id)
      .in('anilist_id', anilistIds);

    if (fetchErr) return { error: fetchErr.message };
    for (const e of existingRows ?? []) {
      existingMap.set(e.anilist_id as number, e as { anilist_id: number; tags: string[] | null; studios: string[] | null });
    }
  }

  const toUpsert: Array<Record<string, unknown>> = [];
  let added = 0;
  let updated = 0;
  const skipped = rows.length - cleanRows.length;
  const now = new Date().toISOString();

  for (const { row, anime } of matchedRows) {
    const existing = existingMap.get(anime.id);
    const { studios: snapStudios, ...baseSnap } = animeToSnapshot(anime);
    const resolvedStudios =
      Array.isArray(snapStudios) && snapStudios.length > 0
        ? snapStudios
        : Array.isArray(existing?.studios) && existing.studios.length > 0
          ? existing.studios
          : null;
    const snap = resolvedStudios ? { ...baseSnap, studios: resolvedStudios } : baseSnap;
    if (existing) {
      updated += 1;
      const mergedTags = Array.from(new Set([...(existing.tags ?? []), ...row.tags]));
      toUpsert.push({
        user_id: user.id,
        anilist_id: anime.id,
        mal_id: row.mal_id,
        status: row.status,
        rating: row.rating,
        tags: mergedTags,
        ...snap,
        ...(row.status === 'completed' ? { completed_at: now } : {}),
        updated_at: now,
      });
    } else {
      added += 1;
      toUpsert.push({
        user_id: user.id,
        anilist_id: anime.id,
        mal_id: row.mal_id,
        status: row.status,
        rating: row.rating,
        tags: row.tags,
        ...snap,
        ...(row.status === 'watching' ? { started_at: now } : {}),
        ...(row.status === 'completed' ? { completed_at: now } : {}),
        updated_at: now,
      });
    }
  }

  if (toUpsert.length > 0) {
    const { error: upsertErr } = await supabase
      .from('library_entries')
      .upsert(toUpsert, { onConflict: 'user_id,anilist_id' });
    if (upsertErr) return { error: upsertErr.message };

    await seedWatchBaselineForImportedAnime(
      matchedRows.map(({ row, anime }) => ({ anime, status: row.status })),
    );
  }

  return { added, updated, skipped, unmatched };
}

export async function exportUserDataAction(format: 'json' | 'csv') {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const [libRes, followsRes, entityFollowsRes] = await Promise.all([
    fetchAllSupabaseRows<Record<string, unknown>>((from, to) =>
      supabase
        .from('library_entries')
        .select('*')
        .eq('user_id', user.id)
        .order('anilist_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllSupabaseRows<Record<string, unknown>>((from, to) =>
      supabase
        .from('release_follows')
        .select('*')
        .eq('user_id', user.id)
        .order('anilist_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllSupabaseRows<Record<string, unknown>>((from, to) =>
      supabase
        .from('entity_follows')
        .select('*')
        .eq('user_id', user.id)
        .order('entity_id', { ascending: true })
        .range(from, to),
    ),
  ]);

  const dateStr = new Date().toISOString().slice(0, 10);

  if (format === 'json') {
    const payload = {
      exportedAt: new Date().toISOString(),
      library: libRes.data ?? [],
      releaseFollows: followsRes.data ?? [],
      entityFollows: entityFollowsRes.data ?? [],
    };
    return {
      filename: `animyx-export-${dateStr}.json`,
      mime: 'application/json',
      content: JSON.stringify(payload, null, 2),
    };
  }

  return {
    filename: `animyx-export-${dateStr}.csv`,
    mime: 'text/csv',
    content: buildExportCsv({
      library: (libRes.data ?? []) as Array<{
        anilist_id: number;
        mal_id?: number | null;
        title?: string | null;
        status: string;
        rating?: number | null;
      }>,
      releaseFollows: (followsRes.data ?? []) as Array<{
        anilist_id: number;
        mal_id?: number | null;
        title?: string | null;
        start_date?: string | null;
      }>,
      entityFollows: (entityFollowsRes.data ?? []) as Array<{
        entity_type: string;
        entity_id: number;
        entity_name?: string | null;
        created_at?: string | null;
      }>,
    }),
  };
}

async function removeUserStorageAvatars(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
): Promise<string | null> {
  const { data: files, error: listErr } = await admin.storage
    .from('avatars')
    .list(userId, { limit: 100 });
  if (listErr) {
    // If bucket doesn't exist yet, treat as non-fatal only when not found
    if (listErr.message.toLowerCase().includes('not found')) return null;
    return listErr.message;
  }
  if (!files || files.length === 0) return null;
  const paths = files.map((f) => `${userId}/${f.name}`);
  const { error: rmErr } = await admin.storage.from('avatars').remove(paths);
  return rmErr ? rmErr.message : null;
}

export async function deleteUserDataAction(confirmationText: string) {
  if (confirmationText.trim() !== 'DELETE') {
    return { error: 'Type DELETE to confirm' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const admin = createAdminClient();
  const defaultAlertOn = !isAdminUser(user);
  const results = await Promise.all([
    supabase.from('library_entries').delete().eq('user_id', user.id),
    supabase.from('release_follows').delete().eq('user_id', user.id),
    supabase.from('entity_follows').delete().eq('user_id', user.id),
    supabase.from('dub_watches').delete().eq('user_id', user.id),
    supabase.from('user_sequel_watches').delete().eq('user_id', user.id),
    supabase.from('user_series_overrides').delete().eq('user_id', user.id),
    supabase.from('user_library_preferences').delete().eq('user_id', user.id),
    supabase.from('alerts').delete().eq('user_id', user.id),
    admin.from('telegram_links').delete().eq('user_id', user.id),
    supabase
      .from('profiles')
      .update({
        last_import_result: null,
        notify_new_episode: defaultAlertOn,
        notify_final_episode: defaultAlertOn,
        notify_sequel: defaultAlertOn,
        notify_dub: defaultAlertOn,
        notify_ptw_monthly: defaultAlertOn,
        quiet_start_hour: null,
        quiet_end_hour: null,
        digest_frequency: 'off',
        last_digest_sent_at: null,
        last_ptw_reminder_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id),
  ]);

  const firstErr = results.find((r) => r.error)?.error;
  if (firstErr) {
    return { error: firstErr.message };
  }

  return { ok: true };
}

export async function deleteUserAccountAction(confirmationText: string) {
  if (confirmationText.trim() !== 'DELETE') {
    return { error: 'Type DELETE to confirm' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };
  if (isAdminUser(user)) {
    return { error: 'Admin accounts cannot be deleted.' };
  }

  const admin = createAdminClient();
  const storageErr = await removeUserStorageAvatars(admin, user.id);
  if (storageErr) {
    return { error: `Could not remove uploaded avatar files: ${storageErr}` };
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: error.message };

  await supabase.auth.signOut();
  return { ok: true };
}
