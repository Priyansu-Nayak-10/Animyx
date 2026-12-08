'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAnimeByMalIds } from '@/lib/anilist/client';
import { animeToSnapshot } from './snapshot';
import type { LibraryStatus } from '@/components/ui/StatusBadge';

export interface MalImportRowInput {
  mal_id: number;
  status: LibraryStatus;
  progress: number;
  rating: number | null;
  tags: string[];
}

export async function getSettingsInitialDataAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const [profileRes, tgRes] = await Promise.all([
    supabase.from('profiles').select('username, timezone').eq('id', user.id).maybeSingle(),
    supabase.from('telegram_links').select('chat_id, linked_at, send_enabled').eq('user_id', user.id).maybeSingle(),
  ]);

  return {
    data: {
      email: user.email ?? '',
      username: (profileRes.data?.username as string | null) ?? '',
      timezone: (profileRes.data?.timezone as string | null) ?? null,
      telegram: tgRes.data
        ? {
            chat_id: tgRes.data.chat_id as string | null,
            linked_at: tgRes.data.linked_at as string | null,
            send_enabled: Boolean(tgRes.data.send_enabled),
          }
        : null,
    },
  };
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

const VALID_STATUSES = new Set<LibraryStatus>(['watching', 'completed', 'plan_to_watch', 'dropped']);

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
      progress: Math.max(0, Math.floor(Number(r.progress) || 0)),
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

  const existingMap = new Map<number, { anilist_id: number; progress: number; tags: string[] | null }>();
  if (anilistIds.length > 0) {
    const { data: existingRows, error: fetchErr } = await supabase
      .from('library_entries')
      .select('anilist_id, progress, tags')
      .eq('user_id', user.id)
      .in('anilist_id', anilistIds);

    if (fetchErr) return { error: fetchErr.message };
    for (const e of existingRows ?? []) {
      existingMap.set(e.anilist_id as number, e as { anilist_id: number; progress: number; tags: string[] | null });
    }
  }

  const toUpsert: Array<Record<string, unknown>> = [];
  let added = 0;
  let updated = 0;
  let skipped = rows.length - cleanRows.length;
  const now = new Date().toISOString();

  for (const { row, anime } of matchedRows) {
    const existing = existingMap.get(anime.id);
    const snap = animeToSnapshot(anime);
    if (existing) {
      // Never overwrite an existing entry that has more progress
      if ((existing.progress ?? 0) > row.progress) {
        skipped += 1;
        continue;
      }
      updated += 1;
      const mergedTags = Array.from(new Set([...(existing.tags ?? []), ...row.tags]));
      toUpsert.push({
        user_id: user.id,
        anilist_id: anime.id,
        mal_id: row.mal_id,
        status: row.status,
        progress: row.progress,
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
        progress: row.progress,
        rating: row.rating,
        tags: row.tags,
        ...snap,
        ...(row.progress > 0 || row.status === 'watching' ? { started_at: now } : {}),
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
  }

  return { added, updated, skipped, unmatched };
}

export async function exportUserDataAction(format: 'json' | 'csv') {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const [libRes, followsRes, listsRes, listItemsRes] = await Promise.all([
    supabase.from('library_entries').select('*').eq('user_id', user.id),
    supabase.from('release_follows').select('*').eq('user_id', user.id),
    supabase.from('lists').select('*').eq('user_id', user.id),
    supabase.from('list_items').select('*').eq('user_id', user.id),
  ]);

  const dateStr = new Date().toISOString().slice(0, 10);

  if (format === 'json') {
    const payload = {
      exportedAt: new Date().toISOString(),
      library: libRes.data ?? [],
      releaseFollows: followsRes.data ?? [],
      lists: listsRes.data ?? [],
      listItems: listItemsRes.data ?? [],
    };
    return {
      filename: `animyx-export-${dateStr}.json`,
      mime: 'application/json',
      content: JSON.stringify(payload, null, 2),
    };
  }

  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines: string[] = ['section,anilist_id,title,status_or_list,progress,rating'];

  for (const r of libRes.data ?? []) {
    lines.push(['library', r.anilist_id, esc(r.title), r.status, r.progress, r.rating ?? ''].join(','));
  }
  for (const f of followsRes.data ?? []) {
    lines.push(['release_follow', f.anilist_id, esc(f.title), f.start_date ?? 'TBA', '', ''].join(','));
  }
  const listNameMap = new Map((listsRes.data ?? []).map((l) => [l.id as string, l.name as string]));
  for (const li of listItemsRes.data ?? []) {
    lines.push(['list', li.anilist_id, esc(li.title), esc(listNameMap.get(li.list_id) ?? li.list_id), '', ''].join(','));
  }

  return {
    filename: `animyx-export-${dateStr}.csv`,
    mime: 'text/csv',
    content: lines.join('\n'),
  };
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
  await Promise.all([
    supabase.from('library_entries').delete().eq('user_id', user.id),
    supabase.from('release_follows').delete().eq('user_id', user.id),
    supabase.from('lists').delete().eq('user_id', user.id),
    supabase.from('alerts').delete().eq('user_id', user.id),
    admin.from('telegram_links').delete().eq('user_id', user.id),
  ]);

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

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: error.message };

  await supabase.auth.signOut();
  return { ok: true };
}
