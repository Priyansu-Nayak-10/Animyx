'use server';

import { unstable_cache } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getBatchAnimeRecommendations } from '@/lib/anilist/client';
import { getDubStatusMapStrict, type DubStatus } from '@/lib/dubs/mydublist';
import type { Anime } from '@/lib/anilist/types';

export async function getHomeRecommendationsAction(
  completedIds: number[],
  excludeIds: number[] = [],
): Promise<{ data: Anime[]; dubStatuses?: Record<number, DubStatus>; error?: string }> {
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
      ['home-recommendations-v2', user.id, ...top10.map(String)],
      { revalidate: 3600 },
    );
    const allRecs = await getCachedForUser();
    const excludeSet = new Set(excludeIds);
    const filtered = allRecs.filter((a) => !excludeSet.has(a.id)).slice(0, 6);
    const malIds = filtered
      .map((a) => a.malId)
      .filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0);
    const dubRes = await getDubStatusMapStrict(malIds);
    return {
      data: filtered,
      dubStatuses: dubRes.ok ? dubRes.statuses : undefined,
    };
  } catch {
    return { data: [], error: 'Failed to load recommendations' };
  }
}
