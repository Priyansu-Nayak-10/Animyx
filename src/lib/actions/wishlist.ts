'use server';

import { createClient } from '@/lib/supabase/server';
import { fetchAnimeSnapshot, type AnimeSnapshot } from './snapshot';
import { upsertLibraryEntryAction } from './library';
import type { LibraryStatus } from '@/components/ui/StatusBadge';

export async function toggleWishlistAction(malId: number, snapshot?: Partial<AnimeSnapshot>) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { data: existing } = await supabase
    .from('wishlist')
    .select('id')
    .eq('user_id', user.id)
    .eq('mal_id', malId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from('wishlist')
      .delete()
      .eq('user_id', user.id)
      .eq('mal_id', malId);
    if (error) return { error: error.message };
    return { removed: true };
  }

  const snap = snapshot?.title ? snapshot : await fetchAnimeSnapshot(malId);
  const { data, error } = await supabase
    .from('wishlist')
    .upsert(
      {
        user_id: user.id,
        mal_id: malId,
        alert_new_release: true,
        alert_next_season: true,
        alert_finished: true,
        title: snap.title ?? null,
        image_url: snap.image_url ?? null,
        type: snap.type ?? null,
        episodes_total: snap.episodes_total ?? null,
        score: snap.score ?? null,
        airing_status: snap.airing_status ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,mal_id' },
    )
    .select()
    .single();

  if (error) return { error: error.message };
  return { data };
}

export async function updateWishlistAlertsAction(
  malId: number,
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
    .eq('mal_id', malId)
    .maybeSingle();

  const snap = existing?.title ? null : await fetchAnimeSnapshot(malId);

  const { data, error } = await supabase
    .from('wishlist')
    .upsert(
      {
        user_id: user.id,
        mal_id: malId,
        ...patch,
        ...(snap ?? {}),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,mal_id' },
    )
    .select()
    .single();

  if (error) return { error: error.message };
  return { data };
}

export async function moveWishlistToLibraryAction(
  malId: number,
  status: LibraryStatus,
  snapshot?: Partial<AnimeSnapshot>,
) {
  const libRes = await upsertLibraryEntryAction({ mal_id: malId, status, snapshot });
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
    .eq('mal_id', malId);

  if (error) return { error: error.message };
  return { data: libRes.data };
}
