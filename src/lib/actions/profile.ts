'use server';

import { createClient } from '@/lib/supabase/server';
import { fetchAnimeSnapshotsBatch } from './snapshot';

export interface ProfileStatsData {
  username: string | null;
  email: string | null;
  avatarUrl: string | null;
  memberSince: string | null;
  totalEntries: number;
  completedCount: number;
  ratedCount: number;
  meanRating: number | null;
  episodesWatched: number;
  watchTimeMinutes: number;
  statusCounts: {
    watching: number;
    plan_to_watch: number;
    completed: number;
  };
  topFormats: Array<{ name: string; count: number }>;
  topGenres: Array<{ name: string; count: number; percent: number }>;
  scoreDistribution: Array<{ score: number; count: number }>;
  topStudios: Array<{ name: string; count: number }>;
}

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

function formatMemberSince(createdAt?: string | null): string | null {
  if (!createdAt) return null;
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

export async function getProfileDashboardAction(): Promise<{ data?: ProfileStatsData; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const [profileRes, libRes] = await Promise.all([
    supabase.from('profiles').select('username, avatar_url').eq('id', user.id).maybeSingle(),
    supabase
      .from('library_entries')
      .select('anilist_id, status, progress, rating, genres, format, duration_minutes')
      .eq('user_id', user.id),
  ]);

  // Fallback if avatar_url column hasn't been migrated yet
  let profileData = profileRes.data as { username?: string | null; avatar_url?: string | null } | null;
  if (profileRes.error) {
    const fallbackProfile = await supabase
      .from('profiles')
      .select('username')
      .eq('id', user.id)
      .maybeSingle();
    profileData = fallbackProfile.data as { username?: string | null } | null;
  }

  if (libRes.error) return { error: libRes.error.message };

  const libRows = (libRes.data ?? []) as Array<{
    anilist_id: number;
    status: string;
    progress: number | null;
    rating: number | null;
    genres: string[] | null;
    format: string | null;
    duration_minutes: number | null;
  }>;

  // Lazy batch backfill for genres (capped at 25 per call)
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

  const totalEntries = libRows.length;
  let completedCount = 0;
  let ratedCount = 0;
  let ratingSum = 0;
  let episodesWatched = 0;
  let watchTimeMinutes = 0;
  const statusCounts = { watching: 0, plan_to_watch: 0, completed: 0 };
  const genreCountsMap: Record<string, number> = {};
  const formatCountsMap: Record<string, number> = {};
  const scoreCounts = new Array<number>(10).fill(0);
  let totalGenreTags = 0;

  for (const r of libRows) {
    if (r.status === 'watching') statusCounts.watching += 1;
    else if (r.status === 'plan_to_watch') statusCounts.plan_to_watch += 1;
    else if (r.status === 'completed') {
      statusCounts.completed += 1;
      completedCount += 1;
    }

    const watchedEps = typeof r.progress === 'number' && r.progress > 0 ? r.progress : 0;
    episodesWatched += watchedEps;
    if (watchedEps > 0 && typeof r.duration_minutes === 'number' && r.duration_minutes > 0) {
      watchTimeMinutes += watchedEps * r.duration_minutes;
    }

    if (typeof r.rating === 'number' && r.rating >= 1 && r.rating <= 10) {
      ratedCount += 1;
      ratingSum += r.rating;
      scoreCounts[Math.round(r.rating) - 1] += 1;
    }

    const fmt = r.format || 'TV';
    formatCountsMap[fmt] = (formatCountsMap[fmt] || 0) + 1;

    for (const g of r.genres ?? []) {
      genreCountsMap[g] = (genreCountsMap[g] || 0) + 1;
      totalGenreTags += 1;
    }
  }

  const meanRating: number | null =
    ratedCount > 0 ? Number((ratingSum / ratedCount).toFixed(1)) : null;

  const topFormats = Object.entries(formatCountsMap)
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count }));

  const denominator = totalGenreTags || 1;
  const topGenres = Object.entries(genreCountsMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({
      name,
      count,
      percent: Math.round((count / denominator) * 100),
    }));

  const scoreDistribution = scoreCounts.map((count, idx) => ({
    score: idx + 1,
    count,
  }));

  return {
    data: {
      username:
        (profileData?.username as string | null) ??
        (user.user_metadata?.username as string | null) ??
        null,
      email: user.email ?? null,
      avatarUrl: (profileData?.avatar_url as string | null) ?? null,
      memberSince: formatMemberSince(user.created_at),
      totalEntries,
      completedCount,
      ratedCount,
      meanRating,
      episodesWatched,
      watchTimeMinutes,
      statusCounts,
      topFormats,
      topGenres,
      scoreDistribution,
      topStudios: [],
    },
  };
}

export async function updateProfileAction(input: {
  username: string;
  avatarUrl: string | null;
}): Promise<{ username?: string; avatarUrl?: string | null; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const cleanUsername = input.username.trim();
  if (!USERNAME_REGEX.test(cleanUsername)) {
    return {
      error: 'Username must be 3 to 20 characters using letters, numbers, and underscores.',
    };
  }

  let cleanAvatar: string | null = null;
  if (typeof input.avatarUrl === 'string' && input.avatarUrl.trim()) {
    const candidate = input.avatarUrl.trim();
    if (
      candidate.startsWith('/avatars/') ||
      candidate.startsWith('https://') ||
      candidate.startsWith('http://') ||
      candidate.startsWith('data:image/')
    ) {
      cleanAvatar = candidate;
    } else {
      return { error: 'Invalid avatar value' };
    }
  }

  const { error } = await supabase
    .from('profiles')
    .upsert(
      {
        id: user.id,
        username: cleanUsername,
        avatar_url: cleanAvatar,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );

  if (error) {
    if (error.code === '23505') return { error: 'That username is already taken.' };
    return { error: error.message };
  }

  return { username: cleanUsername, avatarUrl: cleanAvatar };
}

export async function updateUsernameAction(username: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const clean = username.trim();
  if (!USERNAME_REGEX.test(clean)) {
    return {
      error: 'Username must be 3 to 20 characters using letters, numbers, and underscores.',
    };
  }

  const { error } = await supabase
    .from('profiles')
    .upsert({ id: user.id, username: clean, updated_at: new Date().toISOString() }, { onConflict: 'id' });

  if (error) {
    if (error.code === '23505') return { error: 'That username is already taken.' };
    return { error: error.message };
  }
  return { username: clean };
}
