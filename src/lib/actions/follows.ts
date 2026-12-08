'use server';

import { createClient } from '@/lib/supabase/server';
import { fetchAnimeSnapshot, type AnimeSnapshot } from './snapshot';

export async function toggleFollowAction(
  anilistId: number,
  snapshot?: Partial<AnimeSnapshot> & { start_date?: string | null },
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { data: existing } = await supabase
    .from('release_follows')
    .select('id')
    .eq('user_id', user.id)
    .eq('anilist_id', anilistId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from('release_follows')
      .delete()
      .eq('user_id', user.id)
      .eq('anilist_id', anilistId);
    if (error) return { error: error.message };
    return { following: false };
  }

  const resolved = !snapshot?.title ? await fetchAnimeSnapshot(anilistId) : null;
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from('release_follows')
    .upsert(
      {
        user_id: user.id,
        anilist_id: anilistId,
        mal_id: snapshot?.mal_id ?? resolved?.mal_id ?? null,
        title: snapshot?.title ?? resolved?.title ?? null,
        image_url: snapshot?.image_url ?? resolved?.image_url ?? null,
        format: snapshot?.format ?? resolved?.format ?? null,
        episodes_total: snapshot?.episodes_total ?? resolved?.episodes_total ?? null,
        genres: snapshot?.genres ?? resolved?.genres ?? [],
        airing_status: snapshot?.airing_status ?? resolved?.airing_status ?? 'Not yet aired',
        start_date: snapshot?.start_date ?? null,
        sent_day_before: false,
        sent_release_day: false,
        updated_at: now,
      },
      { onConflict: 'user_id,anilist_id' },
    )
    .select()
    .single();

  if (error) return { error: error.message };
  return { following: true, data };
}
