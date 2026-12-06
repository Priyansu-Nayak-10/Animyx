'use server';

import { createClient } from '@/lib/supabase/server';
import { fetchAnimeSnapshot, type AnimeSnapshot } from './snapshot';
import { upsertLibraryEntryAction } from './library';
import type { LibraryStatus } from '@/components/ui/StatusBadge';

export async function toggleWishlistAction(
  anilistId: number,
  snapshot?: Partial<AnimeSnapshot>,
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { data: existing } = await supabase
    .from('wishlist')
    .select('id')
    .eq('user_id', user.id)
    .eq('anilist_id', anilistId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from('wishlist')
      .delete()
      .eq('user_id', user.id)
      .eq('anilist_id', anilistId);
    if (error) return { error: error.message };
    return { removed: true };
  }

  const snap = snapshot?.title ? snapshot : await fetchAnimeSnapshot(anilistId);
  const { data, error } = await supabase
    .from('wishlist')
    .upsert(
      {
        user_id: user.id,
        anilist_id: anilistId,
        mal_id: snap.mal_id ?? null,
        alert_new_release: true,
        alert_next_season: true,
        alert_finished: true,
        title: snap.title ?? null,
        image_url: snap.image_url ?? null,
        format: snap.format ?? null,
        episodes_total: snap.episodes_total ?? null,
        duration_minutes: snap.duration_minutes ?? null,
        score: snap.score ?? null,
        genres: snap.genres ?? [],
        airing_status: snap.airing_status ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,anilist_id' },
    )
    .select()
    .single();

  if (error) return { error: error.message };
  return { data };
}

export async function updateWishlistAlertsAction(
  anilistId: number,
  patch: { alert_new_release?: boolean; alert_next_season?: boolean; alert_finished?: boolean },
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { data: existing } = await supabase
    .from('wishlist')
    .select('title')
    .eq('user_id', user.id)
    .eq('anilist_id', anilistId)
    .maybeSingle();

  const snap = existing?.title ? null : await fetchAnimeSnapshot(anilistId);

  const { data, error } = await supabase
    .from('wishlist')
    .upsert(
      {
        user_id: user.id,
        anilist_id: anilistId,
        ...patch,
        ...(snap ?? {}),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,anilist_id' },
    )
    .select()
    .single();

  if (error) return { error: error.message };
  return { data };
}

export async function moveWishlistToLibraryAction(
  anilistId: number,
  status: LibraryStatus,
  snapshot?: Partial<AnimeSnapshot>,
) {
  const libRes = await upsertLibraryEntryAction({ anilist_id: anilistId, status, snapshot });
  if ('error' in libRes && libRes.error) return { error: libRes.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { error } = await supabase
    .from('wishlist')
    .delete()
    .eq('user_id', user.id)
    .eq('anilist_id', anilistId);

  if (error) return { error: error.message };
  return { data: libRes.data };
}
