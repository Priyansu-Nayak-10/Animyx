'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUser } from '@/lib/auth/roles';
import { isAllowedAvatarUrl } from '@/config/characterAvatars';
import { extractOwnedAvatarStoragePath } from './avatarUtils';
import { fetchAnimeSnapshotsBatch } from './snapshot';

export interface ProfileStatsData {
  username: string | null;
  email: string | null;
  isAdmin: boolean;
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
      .select('anilist_id, status, rating, genres, format, episodes_total, duration_minutes')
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
    rating: number | null;
    genres: string[] | null;
    format: string | null;
    episodes_total: number | null;
    duration_minutes: number | null;
  }>;

  // Lazy batch backfill for missing genres (capped at 25 per call; skip already-attempted empty [])
  const needsBackfill = libRows
    .filter((r) => r.genres === null)
    .slice(0, 25);

  if (needsBackfill.length > 0) {
    const snapMap = await fetchAnimeSnapshotsBatch(needsBackfill.map((r) => r.anilist_id));
    await Promise.all(
      needsBackfill.map((row) => {
        const snap = snapMap.get(row.anilist_id);
        if (!snap) return Promise.resolve();
        const nextGenres = snap.genres ?? [];
        row.genres = nextGenres;
        return supabase
          .from('library_entries')
          .update({
            genres: nextGenres,
            ...(snap.title ? { title: snap.title } : {}),
            ...(snap.image_url ? { image_url: snap.image_url } : {}),
          })
          .eq('user_id', user.id)
          .eq('anilist_id', row.anilist_id);
      }),
    );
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
      const completedEps =
        typeof r.episodes_total === 'number' && r.episodes_total > 0 ? r.episodes_total : 0;
      episodesWatched += completedEps;
      if (completedEps > 0 && typeof r.duration_minutes === 'number' && r.duration_minutes > 0) {
        watchTimeMinutes += completedEps * r.duration_minutes;
      }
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

  const resolvedUsername =
    (profileData?.username as string | null)?.trim() ||
    (user.user_metadata?.username as string | null)?.trim() ||
    null;

  // Opportunistically fix existing Supabase Auth display name mismatches
  if (
    resolvedUsername &&
    (user.user_metadata?.name !== resolvedUsername ||
      user.user_metadata?.full_name !== resolvedUsername ||
      user.user_metadata?.display_name !== resolvedUsername ||
      user.user_metadata?.username !== resolvedUsername)
  ) {
    try {
      const admin = createAdminClient();
      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...(user.user_metadata ?? {}),
          username: resolvedUsername,
          name: resolvedUsername,
          full_name: resolvedUsername,
          display_name: resolvedUsername,
        },
      });
    } catch {
      // Non-fatal: profile render should still succeed
    }
  }

  return {
    data: {
      username: resolvedUsername,
      email: user.email ?? null,
      isAdmin: isAdminUser(user),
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
    if (isAllowedAvatarUrl(candidate)) {
      cleanAvatar = candidate;
    } else {
      return { error: 'Invalid avatar value' };
    }
  }

  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('avatar_url')
    .eq('id', user.id)
    .maybeSingle();
  const previousAvatarUrl = (existingProfile?.avatar_url as string | null | undefined) ?? null;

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

  // Sync Supabase Auth display name / metadata on every username change for all users
  try {
    await supabase.auth.updateUser({
      data: {
        username: cleanUsername,
        name: cleanUsername,
        full_name: cleanUsername,
        display_name: cleanUsername,
      },
    });
  } catch {
    // Non-fatal: profiles table already updated
  }

  // Delete old uploaded avatar only after DB save succeeds, strictly inside user's own folder
  const oldPath = extractOwnedAvatarStoragePath(previousAvatarUrl, user.id);
  const newPath = extractOwnedAvatarStoragePath(cleanAvatar, user.id);
  if (oldPath && oldPath !== newPath) {
    try {
      await supabase.storage.from('avatars').remove([oldPath]);
    } catch {
      // Non-fatal: DB update already succeeded
    }
  }

  return { username: cleanUsername, avatarUrl: cleanAvatar };
}
