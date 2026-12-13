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
      'mal_id, rating, tags, notes, notify_episodes, started_at, completed_at, title, image_url, format, episodes_total, duration_minutes, score, genres, airing_status, synopsis, year',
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

  const rawTags: string[] = Array.isArray(input.tags)
    ? input.tags
    : ((existing?.tags as string[] | null) ?? []);
  const cleanTags = rawTags
    .map((t: string) => String(t).trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 20);
  const rawNotes = input.notes !== undefined ? input.notes : (existing?.notes ?? null);
  const cleanNotes =
    typeof rawNotes === 'string' ? rawNotes.trim().slice(0, 2000) || null : null;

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
    await Promise.all([
      supabase
        .from('library_entries')
        .update(snap)
        .eq('user_id', user.id)
        .eq('anilist_id', anilistId)
        .is('title', null),
      supabase
        .from('release_follows')
        .update(snap)
        .eq('user_id', user.id)
        .eq('anilist_id', anilistId)
        .is('title', null),
      supabase
        .from('list_items')
        .update(snap)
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
  const unique = Array.from(new Set(anilistIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (unique.length === 0) return {};
  try {
    const list = await getAnimeByIds(unique);
    const map: Record<number, Anime> = {};
    for (const item of list) {
      map[item.id] = item;
    }

    // Non-fatal lazy backfill of synopsis, genres, format, year for rows missing synopsis
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user && list.length > 0) {
        await Promise.all(
          list.map((item) => {
            const patch = {
              synopsis: item.synopsis || null,
              genres: item.genres ?? [],
              format: item.format ?? null,
              year: item.year ?? null,
            };
            return Promise.all([
              supabase
                .from('library_entries')
                .update(patch)
                .eq('user_id', user.id)
                .eq('anilist_id', item.id)
                .is('synopsis', null),
              supabase
                .from('list_items')
                .update(patch)
                .eq('user_id', user.id)
                .eq('anilist_id', item.id)
                .is('synopsis', null),
            ]);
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
