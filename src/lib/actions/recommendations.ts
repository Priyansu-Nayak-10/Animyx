'use server';

import { unstable_cache } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getBatchAnimeRecommendations, searchAnime } from '@/lib/anilist/client';
import type { Anime } from '@/lib/anilist/types';

export async function getHomeRecommendationsAction(
  completedIds: number[],
  excludeIds: number[] = [],
): Promise<{ data: Anime[]; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { data: [] };

  const top10 = completedIds
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, 10);
  if (top10.length < 3) return { data: [] };

  try {
    const getCachedForUser = unstable_cache(
      async () => getBatchAnimeRecommendations(top10),
      ['home-recommendations', user.id, ...top10.map(String)],
      { revalidate: 3600 },
    );
    const allRecs = await getCachedForUser();
    const excludeSet = new Set(excludeIds);
    const filtered = allRecs.filter((a) => !excludeSet.has(a.id)).slice(0, 6);
    return { data: filtered };
  } catch {
    return { data: [], error: 'Failed to load recommendations' };
  }
}

/**
 * Returns upcoming (NOT_YET_RELEASED) anime tailored to the user's top genres,
 * ordered by popularity, excluding anime already in library or release_follows.
 */
export async function getUpcomingForYouAction(limit = 6): Promise<{
  data: Anime[];
  error?: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { data: [] };

  const [{ data: libRows }, { data: followRows }] = await Promise.all([
    supabase
      .from('library_entries')
      .select('anilist_id, status, rating, genres')
      .eq('user_id', user.id),
    supabase.from('release_follows').select('anilist_id').eq('user_id', user.id),
  ]);

  const excludeIds = new Set<number>([
    ...(libRows ?? []).map((r) => r.anilist_id as number),
    ...(followRows ?? []).map((f) => f.anilist_id as number),
  ]);

  // Tally top genres from completed/watching/rated library entries
  const genreWeights = new Map<string, number>();
  for (const row of libRows ?? []) {
    const weight =
      row.status === 'completed'
        ? (row.rating ?? 7)
        : row.status === 'watching'
          ? 6
          : 2;
    for (const g of (row.genres as string[] | null) ?? []) {
      genreWeights.set(g, (genreWeights.get(g) ?? 0) + weight);
    }
  }

  const topGenres = Array.from(genreWeights.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([g]) => g);

  const collected: Anime[] = [];
  const seen = new Set<number>();

  if (topGenres.length > 0) {
    try {
      const res = await searchAnime({
        status: 'NOT_YET_RELEASED',
        genres: topGenres.join(','),
        order_by: 'popularity',
        limit: 18,
      });
      for (const item of res.data) {
        if (!excludeIds.has(item.id) && !seen.has(item.id)) {
          seen.add(item.id);
          collected.push(item);
        }
      }
    } catch {
      // fallback below
    }
  }

  if (collected.length < limit) {
    try {
      const fallback = await searchAnime({
        status: 'NOT_YET_RELEASED',
        order_by: 'popularity',
        limit: 18,
      });
      for (const item of fallback.data) {
        if (!excludeIds.has(item.id) && !seen.has(item.id)) {
          seen.add(item.id);
          collected.push(item);
        }
      }
    } catch {
      // non-fatal
    }
  }

  return { data: collected.slice(0, limit) };
}
