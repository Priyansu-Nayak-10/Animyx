'use server';

import { createClient } from '@/lib/supabase/server';
import { getAnimeRecommendationsCached } from '@/lib/anilist/client';
import type { Anime } from '@/lib/anilist/types';
import { fetchAnimeSnapshotsBatch } from './snapshot';

/**
 * XP & Level Rules (computed server-side from library_entries):
 * - 10 XP per episode watched
 * - +100 XP per completed anime
 * - +25 XP per rated anime
 * - Level = floor(sqrt(xp / 50)) + 1
 */
function computeXpAndLevel(episodesWatched: number, completedCount: number, ratedCount: number) {
  const xp = Math.max(0, episodesWatched * 10 + completedCount * 100 + ratedCount * 25);
  const level = Math.floor(Math.sqrt(xp / 50)) + 1;
  const currentLevelFloorXp = 50 * Math.pow(level - 1, 2);
  const nextLevelXp = 50 * Math.pow(level, 2);
  return { xp, level, currentLevelFloorXp, nextLevelXp };
}

/**
 * Persona Rules:
 * - Fewer than 5 library entries -> "Not enough data yet"
 * - Otherwise combines top genre + completion/binge pace.
 */
function derivePersona(params: {
  totalEntries: number;
  episodesWatched: number;
  completedCount: number;
  topGenre: string | null;
}): { ready: boolean; title: string; subtitle: string } {
  if (params.totalEntries < 5) {
    return {
      ready: false,
      title: 'Not enough data yet',
      subtitle: `Track ${5 - params.totalEntries} more anime to unlock your viewer persona.`,
    };
  }

  const completionRatio = params.completedCount / Math.max(1, params.totalEntries);
  const avgEpsPerShow = params.episodesWatched / Math.max(1, params.totalEntries);
  const genre = params.topGenre || 'Anime';

  let archetype = 'Explorer';
  let paceDesc = 'balancing new premieres and backlist picks';
  if (completionRatio >= 0.65) {
    archetype = 'Completionist';
    paceDesc = 'consistently finishing series from start to end';
  } else if (avgEpsPerShow >= 18) {
    archetype = 'Binge Watcher';
    paceDesc = 'tearing through long-running episode arcs';
  } else if (params.totalEntries >= 15) {
    archetype = 'Curator';
    paceDesc = 'building a diverse, high-taste watchlist';
  }

  return {
    ready: true,
    title: `${genre} ${archetype}`,
    subtitle: `Drawn to ${genre} stories while ${paceDesc}.`,
  };
}

export interface ProfileStatsData {
  username: string | null;
  email: string | null;
  totalEntries: number;
  episodesWatched: number;
  completedCount: number;
  ratedCount: number;
  meanRating: number | null;
  totalMinutes: number;
  xp: number;
  level: number;
  currentLevelFloorXp: number;
  nextLevelXp: number;
  topGenres: Array<{ name: string; count: number; percent: number }>;
  persona: { ready: boolean; title: string; subtitle: string };
  recommendations: Anime[];
}

export async function getProfileDashboardAction(): Promise<{ data?: ProfileStatsData; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  // 1. Load library, release follows, and profile
  const [profileRes, libRes, followRes] = await Promise.all([
    supabase.from('profiles').select('username, xp, level').eq('id', user.id).maybeSingle(),
    supabase
      .from('library_entries')
      .select('anilist_id, status, progress, rating, genres, duration_minutes')
      .eq('user_id', user.id),
    supabase.from('release_follows').select('anilist_id').eq('user_id', user.id),
  ]);

  if (libRes.error) return { error: libRes.error.message };

  const libRows = (libRes.data ?? []) as Array<{
    anilist_id: number;
    status: string;
    progress: number;
    rating: number | null;
    genres: string[] | null;
    duration_minutes: number | null;
  }>;

  // 2. Lazy batch backfill for genres & duration_minutes (capped at 25 per call, batched via AniList)
  const needsBackfill = libRows
    .filter((r) => !r.duration_minutes || !r.genres || r.genres.length === 0)
    .slice(0, 25);

  if (needsBackfill.length > 0) {
    const snapMap = await fetchAnimeSnapshotsBatch(needsBackfill.map((r) => r.anilist_id));
    for (const row of needsBackfill) {
      const snap = snapMap.get(row.anilist_id);
      if (!snap) continue;
      const nextGenres = snap.genres ?? [];
      const nextDuration = snap.duration_minutes ?? 24;
      row.genres = nextGenres;
      row.duration_minutes = nextDuration;
      await supabase
        .from('library_entries')
        .update({
          genres: nextGenres,
          duration_minutes: nextDuration,
          ...(snap.title ? { title: snap.title } : {}),
          ...(snap.image_url ? { image_url: snap.image_url } : {}),
        })
        .eq('user_id', user.id)
        .eq('anilist_id', row.anilist_id);
    }
  }

  // 3. Compute stats via SQL RPC (with clean fallback)
  let totalEntries = libRows.length;
  let episodesWatched = 0;
  let completedCount = 0;
  let ratedCount = 0;
  let meanRating: number | null = null;
  let totalMinutes = 0;
  let genreCountsMap: Record<string, number> = {};

  const { data: rpcRows } = await supabase.rpc('get_user_profile_stats', { p_user_id: user.id });
  const rpcRow = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;

  if (rpcRow) {
    totalEntries = Number(rpcRow.total_entries ?? 0);
    episodesWatched = Number(rpcRow.episodes_watched ?? 0);
    completedCount = Number(rpcRow.completed_count ?? 0);
    ratedCount = Number(rpcRow.rated_count ?? 0);
    meanRating = rpcRow.mean_rating !== null ? Number(rpcRow.mean_rating) : null;
    totalMinutes = Number(rpcRow.total_minutes ?? 0);
    genreCountsMap = (rpcRow.genre_counts as Record<string, number>) ?? {};
  } else {
    let ratingSum = 0;
    for (const r of libRows) {
      episodesWatched += r.progress || 0;
      if (r.status === 'completed') completedCount += 1;
      if (typeof r.rating === 'number') {
        ratedCount += 1;
        ratingSum += r.rating;
      }
      totalMinutes += (r.progress || 0) * (r.duration_minutes || 24);
      for (const g of r.genres ?? []) {
        genreCountsMap[g] = (genreCountsMap[g] || 0) + 1;
      }
    }
    meanRating = ratedCount > 0 ? Number((ratingSum / ratedCount).toFixed(2)) : null;
  }

  // 4. Server-side XP & Level computation + sync to profiles
  const xpData = computeXpAndLevel(episodesWatched, completedCount, ratedCount);
  if (profileRes.data?.xp !== xpData.xp || profileRes.data?.level !== xpData.level) {
    await supabase
      .from('profiles')
      .update({ xp: xpData.xp, level: xpData.level, updated_at: new Date().toISOString() })
      .eq('id', user.id);
  }

  // 5. Top 5 genres
  const sortedGenres = Object.entries(genreCountsMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const genreTotal = sortedGenres.reduce((s, [, c]) => s + c, 0) || 1;
  const topGenres = sortedGenres.map(([name, count]) => ({
    name,
    count,
    percent: Math.round((count / genreTotal) * 100),
  }));

  const persona = derivePersona({
    totalEntries,
    episodesWatched,
    completedCount,
    topGenre: topGenres[0]?.name ?? null,
  });

  // 6. Recommendations from top-rated library entries (cap source anime at 3, cached 6h)
  const excludeIds = new Set<number>([
    ...libRows.map((r) => r.anilist_id),
    ...(followRes.data ?? []).map((f) => f.anilist_id as number),
  ]);

  const topRatedSources = [...libRows]
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 3);

  const recMap = new Map<number, Anime>();
  for (const src of topRatedSources) {
    try {
      const recs = await getAnimeRecommendationsCached(src.anilist_id);
      for (const r of recs) {
        if (excludeIds.has(r.id) || recMap.has(r.id)) continue;
        recMap.set(r.id, {
          id: r.id,
          malId: null,
          title: r.title,
          titleRomaji: r.title,
          image: r.image,
          banner: null,
          synopsis: '',
          score: r.score,
          format: r.format ?? 'TV',
          episodes: null,
          duration: null,
          status: 'Finished',
          rawStatus: null,
          season: null,
          year: null,
          genres: [],
          studios: [],
          nextEpisode: null,
        });
        if (recMap.size >= 12) break;
      }
    } catch {
      // non-fatal recommendation fetch
    }
    if (recMap.size >= 12) break;
  }

  return {
    data: {
      username: (profileRes.data?.username as string | null) ?? (user.user_metadata?.username as string | null) ?? null,
      email: user.email ?? null,
      totalEntries,
      episodesWatched,
      completedCount,
      ratedCount,
      meanRating,
      totalMinutes,
      ...xpData,
      topGenres,
      persona,
      recommendations: Array.from(recMap.values()),
    },
  };
}

export async function updateUsernameAction(username: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const clean = username.trim();
  if (clean.length < 3) return { error: 'Username must be at least 3 characters' };

  const { error } = await supabase
    .from('profiles')
    .upsert({ id: user.id, username: clean, updated_at: new Date().toISOString() }, { onConflict: 'id' });

  if (error) {
    if (error.code === '23505') return { error: 'Username is already taken' };
    return { error: error.message };
  }
  return { username: clean };
}
