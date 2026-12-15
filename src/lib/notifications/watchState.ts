import { createAdminClient } from '@/lib/supabase/admin';
import {
  getAnimeByIds,
  getAnimeSequelRelationsByIds,
  WATCH_CHECK_REVALIDATE_SECONDS,
  type AnimeSequelRelations,
} from '@/lib/anilist/client';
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
  fetchSequelsByIds?: (ids: number[]) => Promise<AnimeSequelRelations[]>;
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
      .select('anilist_id, last_status, next_episode, last_notified_episode')
      .eq('anilist_id', anilistId)
      .maybeSingle();

    if (
      existing &&
      (existing.last_status != null ||
        existing.next_episode != null ||
        existing.last_notified_episode != null)
    ) {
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

    const patch = {
      anilist_id: anime.id,
      last_status: anime.rawStatus ?? null,
      next_airing_at: anime.nextEpisode?.airingAt ?? null,
      next_episode: anime.nextEpisode?.episode ?? null,
      last_notified_episode: computeInitialLastNotifiedEpisode(anime, nowSec),
      last_start_date: formatStartDateString(anime.startDate),
      episodes_total: anime.episodes ?? null,
      last_checked_at: nowIso,
    };

    if (existing) {
      await admin
        .from('anime_watch_state')
        .update(patch)
        .eq('anilist_id', anime.id)
        .is('last_status', null)
        .is('next_episode', null)
        .is('last_notified_episode', null);
    } else {
      await admin.from('anime_watch_state').upsert(patch, {
        onConflict: 'anilist_id',
        ignoreDuplicates: true,
      });
    }

    return { seeded: true };
  } catch {
    return { seeded: false, reason: 'unexpected_error' };
  }
}

/**
 * Records existing SEQUEL IDs silently when an anime is added/moved to Watching or Completed,
 * so the user is never alerted for sequels that already existed before they added the anime.
 */
export async function seedKnownSequelsForAnime(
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
      .select('anilist_id, known_sequel_ids, sequels_checked_at')
      .eq('anilist_id', anilistId)
      .maybeSingle();

    if (existing && existing.sequels_checked_at != null && Array.isArray(existing.known_sequel_ids)) {
      return { seeded: false, reason: 'already_seeded' };
    }

    const fetchSeqFn =
      deps.fetchSequelsByIds ??
      ((ids: number[]) => getAnimeSequelRelationsByIds(ids, WATCH_CHECK_REVALIDATE_SECONDS));

    let rel: AnimeSequelRelations | undefined;
    try {
      const list = await fetchSeqFn([anilistId]);
      rel = list.find((r) => r.id === anilistId);
    } catch {
      return { seeded: false, reason: 'anilist_failed' };
    }

    if (!rel) {
      return { seeded: false, reason: 'not_found' };
    }

    const knownIds = rel.sequels.map((s) => s.id);
    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (existing) {
      await admin
        .from('anime_watch_state')
        .update({ known_sequel_ids: knownIds, sequels_checked_at: nowIso })
        .eq('anilist_id', anilistId)
        .is('sequels_checked_at', null);
    } else {
      await admin.from('anime_watch_state').upsert(
        {
          anilist_id: anilistId,
          known_sequel_ids: knownIds,
          sequels_checked_at: nowIso,
          last_checked_at: nowIso,
        },
        { onConflict: 'anilist_id', ignoreDuplicates: true },
      );
    }

    return { seeded: true };
  } catch {
    return { seeded: false, reason: 'unexpected_error' };
  }
}
