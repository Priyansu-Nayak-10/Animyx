'use server';

import { createClient } from '@/lib/supabase/server';
import { getAnimeByIds } from '@/lib/anilist/client';
import { seedAnimeWatchState, seedKnownSequelsForAnime } from '@/lib/notifications/watchState';
import type { Anime } from '@/lib/anilist/types';
import {
  fetchAnimeSnapshot,
  fetchAnimeSnapshotsBatch,
  type AnimeSnapshot,
} from './snapshot';
import type { LibraryStatus } from '@/components/ui/StatusBadge';
import { isStatusAllowed } from '@/lib/libraryStatus';
import {
  addTagToList,
  MAX_TAG_LENGTH,
  mergeSubmittedTags,
  removeTagFromList,
  sanitizeExistingTags,
} from '@/lib/tagUtils';

export async function upsertLibraryEntryAction(input: {
  anilist_id: number;
  status: LibraryStatus;
  rating?: number | null;
  tags?: string[];
  notes?: string | null;
  notify_episodes?: boolean;
  snapshot?: Partial<AnimeSnapshot>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { data: existing } = await supabase
    .from('library_entries')
    .select(
      'mal_id, rating, tags, notes, notify_episodes, started_at, completed_at, title, image_url, format, episodes_total, duration_minutes, score, genres, studios, airing_status, synopsis, year',
    )
    .eq('user_id', user.id)
    .eq('anilist_id', input.anilist_id)
    .maybeSingle();

  const needsSnapshot =
    (!existing?.title && !input.snapshot?.title) ||
    (!existing?.airing_status && !input.snapshot?.airing_status);
  const resolved = needsSnapshot ? await fetchAnimeSnapshot(input.anilist_id) : null;

  const resolvedAiringStatus =
    input.snapshot?.airing_status ?? existing?.airing_status ?? resolved?.airing_status ?? null;
  if (!isStatusAllowed(resolvedAiringStatus, input.status)) {
    return {
      error: `Cannot set status to "${input.status}" while anime is ${resolvedAiringStatus || 'in its current airing state'}.`,
    };
  }

  const now = new Date().toISOString();
  const nextStartedAt =
    existing?.started_at || (input.status === 'watching' ? now : null);
  const nextCompletedAt =
    input.status === 'completed' ? existing?.completed_at || now : null;

  const rawNotes = input.notes !== undefined ? input.notes : (existing?.notes ?? null);
  const cleanNotes =
    typeof rawNotes === 'string' ? rawNotes.trim().slice(0, 2000) || null : null;
  const cleanTags = Array.isArray(input.tags)
    ? mergeSubmittedTags(input.tags, existing?.tags ?? [])
    : sanitizeExistingTags(existing?.tags ?? []);

  const incomingStudios =
    Array.isArray(input.snapshot?.studios) && input.snapshot.studios.length > 0
      ? input.snapshot.studios
      : Array.isArray(resolved?.studios) && resolved.studios.length > 0
        ? resolved.studios
        : null;
  const existingStudios =
    Array.isArray(existing?.studios) && existing.studios.length > 0
      ? existing.studios
      : null;
  const nextStudios = incomingStudios ?? existingStudios;

  const payload = {
    user_id: user.id,
    anilist_id: input.anilist_id,
    mal_id: input.snapshot?.mal_id ?? existing?.mal_id ?? resolved?.mal_id ?? null,
    status: input.status,
    rating: input.rating !== undefined ? input.rating : (existing?.rating ?? null),
    tags: cleanTags,
    notes: cleanNotes,
    notify_episodes:
      input.notify_episodes !== undefined
        ? input.notify_episodes
        : (existing?.notify_episodes ?? true),
    started_at: nextStartedAt,
    completed_at: nextCompletedAt,
    title: input.snapshot?.title ?? existing?.title ?? resolved?.title ?? null,
    image_url: input.snapshot?.image_url ?? existing?.image_url ?? resolved?.image_url ?? null,
    format: input.snapshot?.format ?? existing?.format ?? resolved?.format ?? null,
    episodes_total:
      input.snapshot?.episodes_total ?? existing?.episodes_total ?? resolved?.episodes_total ?? null,
    score: input.snapshot?.score ?? existing?.score ?? resolved?.score ?? null,
    airing_status:
      input.snapshot?.airing_status ?? existing?.airing_status ?? resolved?.airing_status ?? null,
    ...(input.snapshot?.genres
      ? { genres: input.snapshot.genres }
      : resolved?.genres
        ? { genres: resolved.genres }
        : {}),
    ...(nextStudios ? { studios: nextStudios } : {}),
    ...(input.snapshot?.duration_minutes !== undefined
      ? { duration_minutes: input.snapshot.duration_minutes }
      : resolved?.duration_minutes !== undefined
        ? { duration_minutes: resolved.duration_minutes }
        : {}),
    ...(input.snapshot?.synopsis !== undefined
      ? { synopsis: input.snapshot.synopsis }
      : existing?.synopsis !== undefined
        ? { synopsis: existing.synopsis }
        : resolved?.synopsis !== undefined
          ? { synopsis: resolved.synopsis }
          : {}),
    ...(input.snapshot?.year !== undefined
      ? { year: input.snapshot.year }
      : existing?.year !== undefined
        ? { year: existing.year }
        : resolved?.year !== undefined
          ? { year: resolved.year }
          : {}),
    updated_at: now,
  };

  const { data, error } = await supabase
    .from('library_entries')
    .upsert(payload, { onConflict: 'user_id,anilist_id' })
    .select()
    .single();

  if (error) return { error: error.message };
  if (payload.status === 'watching' && payload.notify_episodes) {
    await seedAnimeWatchState(input.anilist_id);
  }
  if (payload.status === 'watching' || payload.status === 'completed') {
    await seedKnownSequelsForAnime(input.anilist_id);
  }
  return { data };
}

export async function toggleLibraryBellAction(anilistId: number, notifyEpisodes: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('library_entries')
    .update({ notify_episodes: notifyEpisodes, updated_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .eq('anilist_id', anilistId)
    .select()
    .single();

  if (error) return { error: error.message };
  if (notifyEpisodes && data?.status === 'watching') {
    await seedAnimeWatchState(anilistId);
  }
  return { data };
}

export async function removeLibraryEntryAction(anilistId: number) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { error } = await supabase
    .from('library_entries')
    .delete()
    .eq('user_id', user.id)
    .eq('anilist_id', anilistId);

  if (error) return { error: error.message };
  return { ok: true };
}

export async function updateLibraryTagsBatchAction(
  anilistIds: number[],
  op: { type: 'add' | 'remove'; tag: string },
): Promise<{ updatedIds?: number[]; tagsById?: Record<number, string[]>; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const uniqueIds = Array.from(
    new Set(anilistIds.filter((id) => Number.isInteger(id) && id > 0)),
  ).slice(0, 50);
  if (uniqueIds.length === 0) return { error: 'No valid anime IDs provided.' };

  const cleanTag = op.tag.trim();
  if (!cleanTag) return { error: 'Tag cannot be empty.' };
  if (op.type === 'add' && cleanTag.length > MAX_TAG_LENGTH) {
    return { error: `Tags can be at most ${MAX_TAG_LENGTH} characters.` };
  }

  const { data: rows, error: fetchErr } = await supabase
    .from('library_entries')
    .select('anilist_id, tags')
    .eq('user_id', user.id)
    .in('anilist_id', uniqueIds);

  if (fetchErr) return { error: fetchErr.message };
  if (!rows || rows.length === 0) return { error: 'No matching library entries found.' };

  const now = new Date().toISOString();
  const updatedIds: number[] = [];
  const tagsById: Record<number, string[]> = {};
  let firstError: string | null = null;

  for (const row of rows as Array<{ anilist_id: number; tags: string[] | null }>) {
    const currentTags = sanitizeExistingTags(row.tags ?? []);
    let nextTags: string[];
    if (op.type === 'add') {
      const added = addTagToList(currentTags, cleanTag);
      if (!added.ok) {
        // On a stack, if one season already has the tag, skip it cleanly
        if (added.error === 'That tag is already added.') {
          tagsById[row.anilist_id] = currentTags;
          continue;
        }
        if (!firstError) firstError = added.error;
        tagsById[row.anilist_id] = currentTags;
        continue;
      }
      nextTags = added.tags;
    } else {
      nextTags = removeTagFromList(currentTags, cleanTag);
      if (nextTags.length === currentTags.length) {
        tagsById[row.anilist_id] = currentTags;
        continue;
      }
    }

    const { error: updateErr } = await supabase
      .from('library_entries')
      .update({ tags: nextTags, updated_at: now })
      .eq('user_id', user.id)
      .eq('anilist_id', row.anilist_id);

    if (updateErr) {
      if (!firstError) firstError = updateErr.message;
      tagsById[row.anilist_id] = currentTags;
      continue;
    }
    updatedIds.push(row.anilist_id);
    tagsById[row.anilist_id] = nextTags;
  }

  if (firstError) {
    return { error: firstError, updatedIds, tagsById };
  }
  return { updatedIds, tagsById };
}

export async function backfillMissingSnapshotsAction(anilistIds: number[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || anilistIds.length === 0) {
    return { updated: [] as Array<{ anilist_id: number } & AnimeSnapshot> };
  }

  const uniqueIds = [...new Set(anilistIds)].slice(0, 20);
  const snapMap = await fetchAnimeSnapshotsBatch(uniqueIds);
  const updated: Array<{ anilist_id: number } & AnimeSnapshot> = [];

  for (const anilistId of uniqueIds) {
    const snap = snapMap.get(anilistId);
    if (!snap?.title) continue;
    const { studios: snapStudios, ...baseSnap } = snap;
    const libSnap =
      Array.isArray(snapStudios) && snapStudios.length > 0
        ? { ...baseSnap, studios: snapStudios }
        : baseSnap;
    await Promise.all([
      supabase
        .from('library_entries')
        .update(libSnap)
        .eq('user_id', user.id)
        .eq('anilist_id', anilistId)
        .is('title', null),
      supabase
        .from('release_follows')
        .update(baseSnap)
        .eq('user_id', user.id)
        .eq('anilist_id', anilistId)
        .is('title', null),
    ]);
    updated.push({ anilist_id: anilistId, ...snap });
  }

  return { updated };
}

export async function getBatchedAnimeCardsAction(
  anilistIds: number[],
): Promise<Record<number, Anime>> {
  const unique = Array.from(
    new Set(anilistIds.filter((id) => Number.isInteger(id) && id > 0)),
  ).slice(0, 100);
  if (unique.length === 0) return {};
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return {};

    const list = await getAnimeByIds(unique);
    const map: Record<number, Anime> = {};
    for (const item of list) {
      map[item.id] = item;
    }

    // Non-fatal lazy backfill of synopsis, genres, format, year for rows missing synopsis
    try {
      if (list.length > 0) {
        await Promise.all(
          list.map((item) => {
            const patch = {
              synopsis: item.synopsis || null,
              genres: item.genres ?? [],
              format: item.format ?? null,
              year: item.year ?? null,
              ...(Array.isArray(item.studios) && item.studios.length > 0
                ? { studios: item.studios }
                : {}),
            };
            return supabase
              .from('library_entries')
              .update(patch)
              .eq('user_id', user.id)
              .eq('anilist_id', item.id)
              .is('synopsis', null);
          }),
        );
      }
    } catch {
      // Non-fatal: never block card rendering or cache errors
    }

    return map;
  } catch {
    return {};
  }
}
