'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchAllSupabaseRows } from '@/lib/supabase/pagination';
import { isAdminUser } from '@/lib/auth/roles';
import { isAllowedAvatarUrl } from '@/config/characterAvatars';
import { extractOwnedAvatarStoragePath } from './avatarUtils';
import { fetchAnimeSnapshotsBatch } from './snapshot';
import { getStudiosAndCreators } from '@/lib/anilist/features';
import {
  computeLibraryInsights,
  type ComingUpItem,
  type InsightLibraryRow,
  type InsightsComputed,
  type MissingSeriesItem,
} from '@/lib/profileInsights';

export interface ProfileHeaderData {
  username: string | null;
  email: string | null;
  isAdmin: boolean;
  avatarUrl: string | null;
  memberSince: string | null;
}

export interface InsightsDashboardData extends InsightsComputed {
  topStudios: Array<{ name: string; count: number }>;
  comingUp: ComingUpItem[];
  missingFromSeries: MissingSeriesItem[];
  waitingForDubCount: number;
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

export async function getProfileHeaderAction(): Promise<{ data?: ProfileHeaderData; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const profileRes = await supabase
    .from('profiles')
    .select('username, avatar_url')
    .eq('id', user.id)
    .maybeSingle();

  let profileData = profileRes.data as { username?: string | null; avatar_url?: string | null } | null;
  if (profileRes.error) {
    const fallbackProfile = await supabase
      .from('profiles')
      .select('username')
      .eq('id', user.id)
      .maybeSingle();
    profileData = fallbackProfile.data as { username?: string | null } | null;
  }

  const resolvedUsername =
    (profileData?.username as string | null)?.trim() ||
    (user.user_metadata?.username as string | null)?.trim() ||
    null;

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
    },
  };
}

export async function getInsightsDashboardAction(): Promise<{ data?: InsightsDashboardData; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const [libWithStudiosRes, followsRes, dubRes] = await Promise.all([
    fetchAllSupabaseRows<InsightLibraryRow>((from, to) =>
      supabase
        .from('library_entries')
        .select('anilist_id, status, genres, studios, format, episodes_total, duration_minutes, year, title, image_url')
        .eq('user_id', user.id)
        .order('anilist_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllSupabaseRows<{
      anilist_id: number;
      title: string | null;
      image_url: string | null;
      start_date: string | null;
    }>((from, to) =>
      supabase
        .from('release_follows')
        .select('anilist_id, title, image_url, start_date')
        .eq('user_id', user.id)
        .order('anilist_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllSupabaseRows<{
      anilist_id: number;
      title: string | null;
      image_url: string | null;
      last_dub_status: string;
    }>((from, to) =>
      supabase
        .from('dub_watches')
        .select('anilist_id, title, image_url, last_dub_status')
        .eq('user_id', user.id)
        .order('anilist_id', { ascending: true })
        .range(from, to),
    ),
  ]);

  let libRes = libWithStudiosRes;
  if (libRes.error && libRes.error.message.toLowerCase().includes('studios')) {
    libRes = await fetchAllSupabaseRows<InsightLibraryRow>((from, to) =>
      supabase
        .from('library_entries')
        .select('anilist_id, status, genres, format, episodes_total, duration_minutes, year, title, image_url')
        .eq('user_id', user.id)
        .order('anilist_id', { ascending: true })
        .range(from, to),
    );
  }

  if (libRes.error) return { error: libRes.error.message };

  const libRows = libRes.data;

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

  const insights = computeLibraryInsights(libRows);
  const userAnimeIds = new Set(libRows.map((r) => r.anilist_id));
  const watchingRows = libRows.filter((r) => r.status === 'watching');
  const startedIds = libRows
    .filter((r) => r.status === 'watching' || r.status === 'completed')
    .map((r) => r.anilist_id);

  const admin = createAdminClient();
  const nowSec = Math.floor(Date.now() / 1000);

  // Reuse cached DB tables & 7d studio directory cache (zero per-anime API calls)
  const [watchStateRes, startedMembersRes, studioCacheRes, directoryRes] = await Promise.all([
    watchingRows.length > 0
      ? admin
          .from('anime_watch_state')
          .select('anilist_id, next_airing_at, next_episode')
          .in(
            'anilist_id',
            watchingRows.map((r) => r.anilist_id),
          )
          .gt('next_airing_at', nowSec)
      : Promise.resolve({ data: [] as Array<{ anilist_id: number; next_airing_at: number; next_episode: number | null }> }),
    startedIds.length > 0
      ? supabase
          .from('anime_series_members')
          .select('series_root_id')
          .in('anilist_id', startedIds)
      : Promise.resolve({ data: [] as Array<{ series_root_id: number }> }),
    userAnimeIds.size > 0
      ? fetchAllSupabaseRows<{ entity_id: number; works: Array<{ id?: number }> }>((from, to) =>
          admin
            .from('entity_works_cache')
            .select('entity_id, works')
            .eq('entity_type', 'studio')
            .eq('is_finished', true)
            .order('entity_id', { ascending: true })
            .range(from, to),
        )
      : Promise.resolve({ data: [] as Array<{ entity_id: number; works: Array<{ id?: number }> }>, error: null }),
    userAnimeIds.size > 0
      ? getStudiosAndCreators().catch(() => ({ studios: [], creators: [] }))
      : Promise.resolve({ studios: [], creators: [] }),
  ]);

  // 1. Coming up for you (watching next episodes + release follows + waiting-for-dub)
  const comingUp: ComingUpItem[] = [];
  const watchingById = new Map(watchingRows.map((r) => [r.anilist_id, r]));
  for (const ws of (watchStateRes.data ?? []) as Array<{
    anilist_id: number;
    next_airing_at: number;
    next_episode: number | null;
  }>) {
    const entry = watchingById.get(ws.anilist_id);
    if (!entry) continue;
    const epLabel = ws.next_episode ? `Ep ${ws.next_episode}` : 'Next episode';
    const dt = new Date(ws.next_airing_at * 1000);
    const timeLabel = dt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    comingUp.push({
      anilistId: ws.anilist_id,
      title: entry.title || `Anime #${ws.anilist_id}`,
      imageUrl: entry.image_url ?? null,
      kind: 'episode',
      label: `${epLabel} · ${timeLabel}`,
      sortKey: ws.next_airing_at,
    });
  }

  for (const f of (followsRes.data ?? []) as Array<{
    anilist_id: number;
    title: string | null;
    image_url: string | null;
    start_date: string | null;
  }>) {
    const parsedMs = f.start_date ? Date.parse(f.start_date) : NaN;
    comingUp.push({
      anilistId: f.anilist_id,
      title: f.title || `Anime #${f.anilist_id}`,
      imageUrl: f.image_url ?? null,
      kind: 'release',
      label: f.start_date ? `Premieres ${f.start_date}` : 'Release TBA',
      sortKey: Number.isFinite(parsedMs) ? Math.floor(parsedMs / 1000) : Number.MAX_SAFE_INTEGER - 2,
    });
  }

  for (const d of (dubRes.data ?? []) as Array<{
    anilist_id: number;
    title: string | null;
    image_url: string | null;
    last_dub_status: string;
  }>) {
    if (d.last_dub_status === 'full') continue;
    comingUp.push({
      anilistId: d.anilist_id,
      title: d.title || `Anime #${d.anilist_id}`,
      imageUrl: d.image_url ?? null,
      kind: 'dub',
      label: d.last_dub_status === 'partial' ? 'Dub in progress' : 'Waiting for dub',
      sortKey: Number.MAX_SAFE_INTEGER - 1,
    });
  }
  comingUp.sort((a, b) => a.sortKey - b.sortKey);

  // 2. Most watched studios (prefer per-entry studios column when populated, else fallback to entity_works_cache)
  let topStudios = insights.topStudiosFromRows;
  if (topStudios.length === 0) {
    const studioNameById = new Map(directoryRes.studios.map((s) => [s.id, s.name]));
    const studioCounts: Array<{ name: string; count: number }> = [];
    for (const row of (studioCacheRes.data ?? []) as Array<{
      entity_id: number;
      works: Array<{ id?: number }>;
    }>) {
      const name = studioNameById.get(row.entity_id);
      if (!name || !Array.isArray(row.works)) continue;
      const seenIds = new Set<number>();
      for (const w of row.works) {
        if (typeof w?.id === 'number' && userAnimeIds.has(w.id)) {
          seenIds.add(w.id);
        }
      }
      if (seenIds.size > 0) {
        studioCounts.push({ name, count: seenIds.size });
      }
    }
    studioCounts.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    topStudios = studioCounts.slice(0, 3);
  }

  // 3. Missing from your series (unwatched released seasons/movies from started series)
  const missingFromSeries: MissingSeriesItem[] = [];
  const rootIds = Array.from(
    new Set(
      ((startedMembersRes.data ?? []) as Array<{ series_root_id: number }>).map(
        (r) => r.series_root_id,
      ),
    ),
  );
  if (rootIds.length > 0) {
    const [seriesHeadersRes, allMembersRes] = await Promise.all([
      supabase
        .from('anime_series')
        .select('root_anilist_id, title')
        .in('root_anilist_id', rootIds),
      fetchAllSupabaseRows<{
        anilist_id: number;
        series_root_id: number;
        title: string;
        format: string | null;
        raw_status: string | null;
        year: number | null;
        image_url: string | null;
        is_main_season: boolean;
      }>((from, to) =>
        supabase
          .from('anime_series_members')
          .select('anilist_id, series_root_id, title, format, raw_status, year, image_url, position, is_main_season')
          .in('series_root_id', rootIds)
          .order('series_root_id', { ascending: true })
          .order('position', { ascending: true })
          .order('anilist_id', { ascending: true })
          .range(from, to),
      ),
    ]);

    const seriesTitleMap = new Map(
      ((seriesHeadersRes.data ?? []) as Array<{ root_anilist_id: number; title: string }>).map(
        (s) => [s.root_anilist_id, s.title],
      ),
    );
    for (const m of (allMembersRes.data ?? []) as Array<{
      anilist_id: number;
      series_root_id: number;
      title: string;
      format: string | null;
      raw_status: string | null;
      year: number | null;
      image_url: string | null;
      is_main_season: boolean;
    }>) {
      if (userAnimeIds.has(m.anilist_id)) continue;
      if (m.raw_status !== 'FINISHED' && m.raw_status !== 'RELEASING') continue;
      const isMovie = (m.format ?? '').trim().toUpperCase() === 'MOVIE';
      if (!m.is_main_season && !isMovie) continue;
      missingFromSeries.push({
        anilistId: m.anilist_id,
        seriesTitle: seriesTitleMap.get(m.series_root_id) || m.title,
        title: m.title,
        format: m.format,
        year: m.year,
        imageUrl: m.image_url,
      });
    }
  }

  return {
    data: {
      ...insights,
      topStudios,
      comingUp,
      missingFromSeries: missingFromSeries.slice(0, 12),
      waitingForDubCount: (dubRes.data ?? []).length,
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
