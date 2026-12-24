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

/**
 * Silently seeds `anime_watch_state` (episodes + known sequels) for a batch of MAL-imported
 * anime so tracking starts immediately without alerting on already-released episodes or sequels.
 */
export async function seedWatchBaselineForImportedAnime(
  items: Array<{ anime: Anime; status: 'watching' | 'plan_to_watch' | 'completed' }>,
  deps: WatchStateDeps = {},
): Promise<{ watchingSeeded: number; sequelsSeeded: number }> {
  if (items.length === 0) return { watchingSeeded: 0, sequelsSeeded: 0 };

  let watchingSeeded = 0;
  let sequelsSeeded = 0;

  try {
    const admin = deps.admin ?? createAdminClient();
    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();
    const nowSec = Math.floor(nowMs / 1000);
    const nowIso = new Date(nowMs).toISOString();

    const watchingItems = items.filter((i) => i.status === 'watching');
    if (watchingItems.length > 0) {
      const watchIds = Array.from(new Set(watchingItems.map((i) => i.anime.id)));
      const { data: existingRows } = await admin
        .from('anime_watch_state')
        .select('anilist_id, last_status, next_episode, last_notified_episode')
        .in('anilist_id', watchIds);

      const seededIds = new Set(
        (existingRows ?? [])
          .filter(
            (r) =>
              r.last_status != null ||
              r.next_episode != null ||
              r.last_notified_episode != null,
          )
          .map((r) => r.anilist_id as number),
      );
      const existingEmptyIds = new Set(
        (existingRows ?? [])
          .filter((r) => !seededIds.has(r.anilist_id as number))
          .map((r) => r.anilist_id as number),
      );

      const toInsert: Array<Record<string, unknown>> = [];
      for (const { anime } of watchingItems) {
        if (seededIds.has(anime.id)) continue;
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
        if (existingEmptyIds.has(anime.id)) {
          await admin
            .from('anime_watch_state')
            .update(patch)
            .eq('anilist_id', anime.id)
            .is('last_status', null)
            .is('next_episode', null)
            .is('last_notified_episode', null);
        } else {
          toInsert.push(patch);
        }
        watchingSeeded += 1;
      }

      if (toInsert.length > 0) {
        await admin.from('anime_watch_state').upsert(toInsert, {
          onConflict: 'anilist_id',
          ignoreDuplicates: true,
        });
      }
    }

    const seqCandidates = items.filter(
      (i) => i.status === 'watching' || i.status === 'completed',
    );
    if (seqCandidates.length > 0) {
      const seqIds = Array.from(new Set(seqCandidates.map((i) => i.anime.id)));
      const { data: existingSeqRows } = await admin
        .from('anime_watch_state')
        .select('anilist_id, known_sequel_ids, sequels_checked_at')
        .in('anilist_id', seqIds);

      const alreadySeqSeeded = new Set(
        (existingSeqRows ?? [])
          .filter((r) => r.sequels_checked_at != null && Array.isArray(r.known_sequel_ids))
          .map((r) => r.anilist_id as number),
      );
      const existingSeqEmpty = new Set(
        (existingSeqRows ?? [])
          .filter((r) => !alreadySeqSeeded.has(r.anilist_id as number))
          .map((r) => r.anilist_id as number),
      );

      const needSeqIds = seqIds.filter((id) => !alreadySeqSeeded.has(id));
      if (needSeqIds.length > 0) {
        const fetchSeqFn =
          deps.fetchSequelsByIds ??
          ((ids: number[]) => getAnimeSequelRelationsByIds(ids, WATCH_CHECK_REVALIDATE_SECONDS));
        try {
          const rels = await fetchSeqFn(needSeqIds);
          const toInsertSeq: Array<Record<string, unknown>> = [];
          for (const rel of rels) {
            const knownIds = rel.sequels.map((s) => s.id);
            if (existingSeqEmpty.has(rel.id)) {
              await admin
                .from('anime_watch_state')
                .update({ known_sequel_ids: knownIds, sequels_checked_at: nowIso })
                .eq('anilist_id', rel.id)
                .is('sequels_checked_at', null);
            } else {
              toInsertSeq.push({
                anilist_id: rel.id,
                known_sequel_ids: knownIds,
                sequels_checked_at: nowIso,
                last_checked_at: nowIso,
              });
            }
            sequelsSeeded += 1;
          }
          if (toInsertSeq.length > 0) {
            await admin.from('anime_watch_state').upsert(toInsertSeq, {
              onConflict: 'anilist_id',
              ignoreDuplicates: true,
            });
          }
        } catch {
          // Non-fatal: daily job will seed sequels silently if AniList fails here
        }
      }
    }
  } catch {
    // Non-fatal: import must never fail due to watch-state seeding
  }

  return { watchingSeeded, sequelsSeeded };
}
