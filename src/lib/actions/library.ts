'use server';

import { createClient } from '@/lib/supabase/server';
import { fetchAnimeSnapshot, type AnimeSnapshot } from './snapshot';
import type { LibraryStatus } from '@/components/ui/StatusBadge';

export async function upsertLibraryEntryAction(input: {
  mal_id: number;
  status: LibraryStatus;
  progress?: number;
  rating?: number | null;
  tags?: string[];
  notes?: string | null;
  snapshot?: Partial<AnimeSnapshot>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { data: existing } = await supabase
    .from('library_entries')
    .select('progress, rating, tags, notes, started_at, completed_at, title, image_url, type, episodes_total, score, airing_status')
    .eq('user_id', user.id)
    .eq('mal_id', input.mal_id)
    .maybeSingle();

  const needsSnapshot = !existing?.title && !input.snapshot?.title;
  const resolved = needsSnapshot ? await fetchAnimeSnapshot(input.mal_id) : null;

  const now = new Date().toISOString();
  const nextProgress = input.progress ?? existing?.progress ?? 0;
  const nextStartedAt =
    existing?.started_at || (nextProgress > 0 || input.status === 'watching' ? now : null);
  const nextCompletedAt =
    input.status === 'completed' ? existing?.completed_at || now : null;

  const payload = {
    user_id: user.id,
    mal_id: input.mal_id,
    status: input.status,
    progress: Math.max(0, nextProgress),
    rating: input.rating !== undefined ? input.rating : (existing?.rating ?? null),
    tags: input.tags ?? existing?.tags ?? [],
    notes: input.notes !== undefined ? input.notes : (existing?.notes ?? null),
    started_at: nextStartedAt,
    completed_at: nextCompletedAt,
    title: input.snapshot?.title ?? existing?.title ?? resolved?.title ?? null,
    image_url: input.snapshot?.image_url ?? existing?.image_url ?? resolved?.image_url ?? null,
    type: input.snapshot?.type ?? existing?.type ?? resolved?.type ?? null,
    episodes_total: input.snapshot?.episodes_total ?? existing?.episodes_total ?? resolved?.episodes_total ?? null,
    score: input.snapshot?.score ?? existing?.score ?? resolved?.score ?? null,
    airing_status: input.snapshot?.airing_status ?? existing?.airing_status ?? resolved?.airing_status ?? null,
    updated_at: now,
  };

  const { data, error } = await supabase
    .from('library_entries')
    .upsert(payload, { onConflict: 'user_id,mal_id' })
    .select()
    .single();

  if (error) return { error: error.message };
  return { data };
}

export async function removeLibraryEntryAction(malId: number) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { error } = await supabase
    .from('library_entries')
    .delete()
    .eq('user_id', user.id)
    .eq('mal_id', malId);

  if (error) return { error: error.message };
  return { ok: true };
}

export async function backfillMissingSnapshotsAction(malIds: number[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || malIds.length === 0) return { updated: [] as Array<{ mal_id: number } & AnimeSnapshot> };

  const uniqueIds = [...new Set(malIds)].slice(0, 6);
  const updated: Array<{ mal_id: number } & AnimeSnapshot> = [];

  for (const malId of uniqueIds) {
    const snap = await fetchAnimeSnapshot(malId);
    if (!snap.title) continue;
    await Promise.all([
      supabase.from('library_entries').update(snap).eq('user_id', user.id).eq('mal_id', malId).is('title', null),
      supabase.from('wishlist').update(snap).eq('user_id', user.id).eq('mal_id', malId).is('title', null),
      supabase.from('list_items').update(snap).eq('user_id', user.id).eq('mal_id', malId).is('title', null),
    ]);
    updated.push({ mal_id: malId, ...snap });
  }

  return { updated };
}
