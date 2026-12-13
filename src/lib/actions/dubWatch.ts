'use server';

import { createClient } from '@/lib/supabase/server';
import { getDubStatus, type DubStatus } from '@/lib/dubs/mydublist';
import { fetchAnimeSnapshot, type AnimeSnapshot } from './snapshot';

export async function toggleDubWatchAction(
  anilistId: number,
  snapshot?: Partial<AnimeSnapshot>,
  knownDubStatus?: DubStatus,
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { data: existing } = await supabase
    .from('dub_watches')
    .select('id')
    .eq('user_id', user.id)
    .eq('anilist_id', anilistId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from('dub_watches')
      .delete()
      .eq('user_id', user.id)
      .eq('anilist_id', anilistId);
    if (error) return { error: error.message };
    return { watching: false };
  }

  const resolved = !snapshot?.title || snapshot.mal_id === undefined
    ? await fetchAnimeSnapshot(anilistId)
    : null;

  const malId = snapshot?.mal_id ?? resolved?.mal_id ?? null;
  let initialDub: DubStatus = knownDubStatus ?? 'none';
  if (!knownDubStatus && malId) {
    try {
      initialDub = await getDubStatus(malId);
    } catch {
      initialDub = 'none';
    }
  }

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('dub_watches')
    .upsert(
      {
        user_id: user.id,
        anilist_id: anilistId,
        mal_id: malId,
        title: snapshot?.title ?? resolved?.title ?? null,
        image_url: snapshot?.image_url ?? resolved?.image_url ?? null,
        format: snapshot?.format ?? resolved?.format ?? null,
        episodes_total: snapshot?.episodes_total ?? resolved?.episodes_total ?? null,
        score: snapshot?.score ?? resolved?.score ?? null,
        genres: snapshot?.genres ?? resolved?.genres ?? [],
        airing_status: snapshot?.airing_status ?? resolved?.airing_status ?? null,
        synopsis: snapshot?.synopsis ?? resolved?.synopsis ?? null,
        year: snapshot?.year ?? resolved?.year ?? null,
        initial_dub_status: initialDub,
        last_dub_status: initialDub,
        dub_updated_at: initialDub !== 'none' ? now : null,
        updated_at: now,
      },
      { onConflict: 'user_id,anilist_id' },
    )
    .select()
    .single();

  if (error) return { error: error.message };
  return { watching: true, data };
}

export async function removeDubWatchAction(anilistId: number) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { error } = await supabase
    .from('dub_watches')
    .delete()
    .eq('user_id', user.id)
    .eq('anilist_id', anilistId);

  if (error) return { error: error.message };
  return { ok: true };
}
