'use server';

import { createClient } from '@/lib/supabase/server';
import { getAnimeByIds, getAnimeRecommendationsCached } from '@/lib/anilist/client';
import type { Anime } from '@/lib/anilist/types';
import { fetchAnimeSnapshotsBatch } from './snapshot';

/**
 * XP & Level Rules (computed server-side from library_entries):
 * - 25 XP per tracked anime
 * - +100 XP per completed anime
 * - +25 XP per rated anime
 * - Level = floor(sqrt(xp / 50)) + 1
 */
function computeXpAndLevel(totalEntries: number, completedCount: number, ratedCount: number) {
  const xp = Math.max(0, totalEntries * 25 + completedCount * 100 + ratedCount * 25);
  const level = Math.floor(Math.sqrt(xp / 50)) + 1;
  const currentLevelFloorXp = 50 * Math.pow(level - 1, 2);
  const nextLevelXp = 50 * Math.pow(level, 2);
  return { xp, level, currentLevelFloorXp, nextLevelXp };
}

/**
 * Persona Rules:
 * - Fewer than 5 library entries -> "Not enough data yet"
 * - Otherwise combines top genre + completion/curation style.
 */
function derivePersona(params: {
  totalEntries: number;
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
  const genre = params.topGenre || 'Anime';

  let archetype = 'Explorer';
  let paceDesc = 'balancing new premieres and backlist picks';
  if (completionRatio >= 0.65) {
    archetype = 'Completionist';
    paceDesc = 'consistently finishing series from start to end';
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
  completedCount: number;
  ratedCount: number;
  meanRating: number | null;
  completedWatchMinutes: number;
  statusCounts: {
    watching: number;
    plan_to_watch: number;
    completed: number;
  };
  topFormats: Array<{ name: string; count: number }>;
  completedByYear: Array<{ year: number; count: number }>;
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
      .select('anilist_id, status, rating, genres, format, episodes_total, duration_minutes, completed_at')
      .eq('user_id', user.id),
    supabase.from('release_follows').select('anilist_id').eq('user_id', user.id),
  ]);

  if (libRes.error) return { error: libRes.error.message };

  const libRows = (libRes.data ?? []) as Array<{
    anilist_id: number;
    status: string;
    rating: number | null;
    genres: string[] | null;
    format: string | null;
    episodes_total: number | null;
    duration_minutes: number | null;
    completed_at: string | null;
  }>;

  // 2. Lazy batch backfill for genres (capped at 25 per call, batched via AniList)
  const needsBackfill = libRows
    .filter((r) => !r.genres || r.genres.length === 0)
    .slice(0, 25);

  if (needsBackfill.length > 0) {
    const snapMap = await fetchAnimeSnapshotsBatch(needsBackfill.map((r) => r.anilist_id));
    for (const row of needsBackfill) {
      const snap = snapMap.get(row.anilist_id);
      if (!snap) continue;
      const nextGenres = snap.genres ?? [];
      row.genres = nextGenres;
      await supabase
        .from('library_entries')
        .update({
          genres: nextGenres,
          ...(snap.title ? { title: snap.title } : {}),
          ...(snap.image_url ? { image_url: snap.image_url } : {}),
        })
        .eq('user_id', user.id)
        .eq('anilist_id', row.anilist_id);
    }
  }

  // 3. Compute stats from library_entries (without progress dependency)
  const totalEntries = libRows.length;
  let completedCount = 0;
  let ratedCount = 0;
  let ratingSum = 0;
  let completedWatchMinutes = 0;
  const statusCounts = { watching: 0, plan_to_watch: 0, completed: 0 };
  const genreCountsMap: Record<string, number> = {};
  const formatCountsMap: Record<string, number> = {};
  const yearCountsMap: Record<number, number> = {};

  for (const r of libRows) {
    if (r.status === 'watching') statusCounts.watching += 1;
    else if (r.status === 'plan_to_watch') statusCounts.plan_to_watch += 1;
    else if (r.status === 'completed') {
      statusCounts.completed += 1;
      completedCount += 1;
      const eps = r.episodes_total && r.episodes_total > 0 ? r.episodes_total : 12;
      const dur = r.duration_minutes && r.duration_minutes > 0 ? r.duration_minutes : 24;
      completedWatchMinutes += eps * dur;
      if (r.completed_at) {
        const y = new Date(r.completed_at).getUTCFullYear();
        if (Number.isFinite(y) && y > 1990) {
          yearCountsMap[y] = (yearCountsMap[y] || 0) + 1;
        }
      }
    }
    if (typeof r.rating === 'number') {
      ratedCount += 1;
      ratingSum += r.rating;
    }
    const fmt = r.format || 'TV';
    formatCountsMap[fmt] = (formatCountsMap[fmt] || 0) + 1;
    for (const g of r.genres ?? []) {
      genreCountsMap[g] = (genreCountsMap[g] || 0) + 1;
    }
  }
  const meanRating: number | null = ratedCount > 0 ? Number((ratingSum / ratedCount).toFixed(2)) : null;

  const topFormats = Object.entries(formatCountsMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));

  const completedByYear = Object.entries(yearCountsMap)
    .map(([y, count]) => ({ year: Number(y), count }))
    .sort((a, b) => b.year - a.year)
    .slice(0, 6);

  // 4. Server-side XP & Level computation + sync to profiles
  const xpData = computeXpAndLevel(totalEntries, completedCount, ratedCount);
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

  // Enrich recommendations in one batched AniList call so cards have synopsis/genres/episodes
  let enrichedRecs = Array.from(recMap.values());
  if (enrichedRecs.length > 0) {
    try {
      const fullList = await getAnimeByIds(enrichedRecs.map((r) => r.id));
      const fullById = new Map(fullList.map((a) => [a.id, a]));
      enrichedRecs = enrichedRecs.map((r) => fullById.get(r.id) ?? r);
    } catch {
      // keep fallback recs
    }
  }

  return {
    data: {
      username: (profileRes.data?.username as string | null) ?? (user.user_metadata?.username as string | null) ?? null,
      email: user.email ?? null,
      totalEntries,
      completedCount,
      ratedCount,
      meanRating,
      completedWatchMinutes,
      statusCounts,
      topFormats,
      completedByYear,
      ...xpData,
      topGenres,
      persona,
      recommendations: enrichedRecs,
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
