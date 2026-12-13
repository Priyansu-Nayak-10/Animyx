import { createAdminClient } from '@/lib/supabase/admin';
import { getAnimeByIds, WATCH_CHECK_REVALIDATE_SECONDS } from '@/lib/anilist/client';
import type { Anime } from '@/lib/anilist/types';
import { formatStartDateString } from '@/lib/utils';

export function computeInitialLastNotifiedEpisode(anime: Anime, nowSec: number): number | null {
  if (typeof anime.nextEpisode?.episode === 'number') {
    if (anime.nextEpisode.airingAt <= nowSec) {
      return anime.nextEpisode.episode;
    }
    return Math.max(0, anime.nextEpisode.episode - 1);
  }
  if (typeof anime.episodes === 'number' && anime.rawStatus === 'FINISHED') {
    return anime.episodes;
  }
  return null;
}

export interface WatchStateDeps {
  admin?: ReturnType<typeof createAdminClient>;
  fetchAnimeByIds?: (ids: number[]) => Promise<Anime[]>;
  nowMs?: () => number;
}

/**
 * Seeds `anime_watch_state` when an anime is added/moved to Watching or has its bell turned on.
 * Never throws on AniList or DB errors so library mutations always succeed.
 */
export async function seedAnimeWatchState(
  anilistId: number,
  deps: WatchStateDeps = {},
): Promise<{ seeded: boolean; reason?: string }> {
  if (!Number.isInteger(anilistId) || anilistId <= 0) {
    return { seeded: false, reason: 'invalid_id' };
  }

  try {
    const admin = deps.admin ?? createAdminClient();
    const { data: existing } = await admin
      .from('anime_watch_state')
      .select('anilist_id')
      .eq('anilist_id', anilistId)
      .maybeSingle();

    if (existing) {
      return { seeded: false, reason: 'already_exists' };
    }

    const fetchFn =
      deps.fetchAnimeByIds ?? ((ids: number[]) => getAnimeByIds(ids, WATCH_CHECK_REVALIDATE_SECONDS));

    let anime: Anime | undefined;
    try {
      const list = await fetchFn([anilistId]);
      anime = list.find((a) => a.id === anilistId);
    } catch {
      return { seeded: false, reason: 'anilist_failed' };
    }

    if (!anime) {
      return { seeded: false, reason: 'not_found' };
    }

    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();
    const nowSec = Math.floor(nowMs / 1000);
    const nowIso = new Date(nowMs).toISOString();

    await admin.from('anime_watch_state').upsert(
      {
        anilist_id: anime.id,
        last_status: anime.rawStatus ?? null,
        next_airing_at: anime.nextEpisode?.airingAt ?? null,
        next_episode: anime.nextEpisode?.episode ?? null,
        last_notified_episode: computeInitialLastNotifiedEpisode(anime, nowSec),
        last_start_date: formatStartDateString(anime.startDate),
        episodes_total: anime.episodes ?? null,
        last_checked_at: nowIso,
      },
      { onConflict: 'anilist_id', ignoreDuplicates: true },
    );

    return { seeded: true };
  } catch {
    return { seeded: false, reason: 'unexpected_error' };
  }
}
