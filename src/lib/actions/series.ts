'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchAllSupabaseRows } from '@/lib/supabase/pagination';
import { getAnimeExtrasByIds } from '@/lib/anilist/client';
import {
  buildAndPersistSeriesBatch,
  readSeriesForAnimeIds,
  refreshSeriesChainsBySeedIds,
} from '@/lib/series/repository';
import type { ClientSeriesInfo, SeriesExtraItem } from '@/lib/series/types';

const MANUAL_REFRESH_COOLDOWN_MS = 5 * 60 * 1000;
const manualRefreshTimestamps = new Map<string, number>();

/**
 * Verifies that every requested anilist_id belongs to the authenticated user's
 * own `library_entries` so users cannot probe or trigger AniList fetches for arbitrary IDs.
 */
async function filterUserOwnedAnimeIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  anilistIds: number[],
): Promise<number[]> {
  const unique = Array.from(
    new Set(anilistIds.filter((id) => Number.isInteger(id) && id > 0)),
  );
  if (unique.length === 0) return [];

  const { data, error } = await supabase
    .from('library_entries')
    .select('anilist_id')
    .eq('user_id', userId)
    .in('anilist_id', unique);

  if (error || !data) return [];
  return data.map((row) => row.anilist_id as number);
}

export async function getCompletedSeriesGroupsAction(anilistIds: number[]): Promise<{
  ready: boolean;
  series: ClientSeriesInfo[];
  deferredIds: number[];
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ready: false, series: [], deferredIds: [] };

  try {
    const ownedIds = await filterUserOwnedAnimeIds(supabase, user.id, anilistIds);
    if (ownedIds.length === 0) {
      return { ready: true, series: [], deferredIds: [] };
    }
    return await readSeriesForAnimeIds(ownedIds);
  } catch {
    return { ready: false, series: [], deferredIds: [] };
  }
}

export async function buildMissingSeriesBatchAction(anilistIds: number[]): Promise<{
  ok: boolean;
  ready: boolean;
  built: number;
  series: ClientSeriesInfo[];
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, ready: false, built: 0, series: [] };

  try {
    const ownedIds = await filterUserOwnedAnimeIds(supabase, user.id, anilistIds);
    if (ownedIds.length === 0) {
      return { ok: true, ready: true, built: 0, series: [] };
    }
    return await buildAndPersistSeriesBatch(ownedIds);
  } catch {
    return { ok: false, ready: true, built: 0, series: [] };
  }
}

export async function getUserStackStateAction(): Promise<{
  ready: boolean;
  stackSeasons: boolean | null;
  excludedIds: number[];
  cooldownRemainingSec: number;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ready: false, stackSeasons: null, excludedIds: [], cooldownRemainingSec: 0 };
  }

  try {
    const [prefRes, overridesRes] = await Promise.all([
      supabase
        .from('user_library_preferences')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('user_series_overrides')
        .select('anilist_id')
        .eq('user_id', user.id)
        .eq('excluded_from_stack', true),
    ]);

    if (prefRes.error || overridesRes.error) {
      return { ready: false, stackSeasons: null, excludedIds: [], cooldownRemainingSec: 0 };
    }

    const prefRow = prefRes.data as {
      stack_seasons?: boolean;
      last_manual_series_refresh_at?: string | null;
    } | null;

    const stackSeasons =
      typeof prefRow?.stack_seasons === 'boolean' ? prefRow.stack_seasons : null;
    const excludedIds = (overridesRes.data ?? [])
      .map((r) => r.anilist_id as number)
      .filter((id) => Number.isInteger(id) && id > 0);

    let cooldownRemainingSec = 0;
    const lastRefreshIso = prefRow?.last_manual_series_refresh_at;
    if (lastRefreshIso) {
      const elapsed = Date.now() - Date.parse(lastRefreshIso);
      if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < MANUAL_REFRESH_COOLDOWN_MS) {
        cooldownRemainingSec = Math.ceil((MANUAL_REFRESH_COOLDOWN_MS - elapsed) / 1000);
      }
    }

    return { ready: true, stackSeasons, excludedIds, cooldownRemainingSec };
  } catch {
    return { ready: false, stackSeasons: null, excludedIds: [], cooldownRemainingSec: 0 };
  }
}

export async function setStackSeasonsPreferenceAction(
  stackSeasons: boolean,
): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };

  try {
    const { error } = await supabase
      .from('user_library_preferences')
      .upsert(
        {
          user_id: user.id,
          stack_seasons: Boolean(stackSeasons),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );

    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

export async function setSeriesOverrideAction(
  anilistId: number,
  excluded: boolean,
): Promise<{ ok: boolean; error?: string }> {
  if (!Number.isInteger(anilistId) || anilistId <= 0) {
    return { ok: false, error: 'Invalid anime ID' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not authenticated' };

  try {
    if (excluded) {
      const owned = await filterUserOwnedAnimeIds(supabase, user.id, [anilistId]);
      if (owned.length === 0) {
        return { ok: false, error: 'Anime not in library' };
      }

      const { error } = await supabase
        .from('user_series_overrides')
        .upsert(
          {
            user_id: user.id,
            anilist_id: anilistId,
            excluded_from_stack: true,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,anilist_id' },
        );
      if (error) return { ok: false, error: error.message };
    } else {
      const { error } = await supabase
        .from('user_series_overrides')
        .delete()
        .eq('user_id', user.id)
        .eq('anilist_id', anilistId);
      if (error) return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not update stack preference' };
  }
}

export async function refreshUserCompletedSeriesAction(seedIds: number[]): Promise<{
  ok: boolean;
  ready: boolean;
  cooldownRemainingSec: number;
  refreshed: number;
  series: ClientSeriesInfo[];
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, ready: false, cooldownRemainingSec: 0, refreshed: 0, series: [] };
  }

  // Only allow refreshing anime that belong to this user's own completed library
  const { data: userCompleted } = await fetchAllSupabaseRows<{ anilist_id: number }>((from, to) =>
    supabase
      .from('library_entries')
      .select('anilist_id')
      .eq('user_id', user.id)
      .eq('status', 'completed')
      .order('anilist_id', { ascending: true })
      .range(from, to),
  );

  const ownedCompletedIds = new Set(
    userCompleted.map((r) => r.anilist_id),
  );
  if (ownedCompletedIds.size === 0) {
    return { ok: true, ready: true, cooldownRemainingSec: 0, refreshed: 0, series: [] };
  }

  // Also map any requested root IDs back to an anime ID owned by this user
  const ownedSet = Array.from(ownedCompletedIds);
  const ownedSeries = await readSeriesForAnimeIds(ownedSet);
  const allowedSeeds = new Set<number>(ownedSet);
  for (const s of ownedSeries.series) {
    allowedSeeds.add(s.rootAnilistId);
  }
  const verifiedSeeds = seedIds.filter((id) => allowedSeeds.has(id));
  if (verifiedSeeds.length === 0) {
    return { ok: true, ready: true, cooldownRemainingSec: 0, refreshed: 0, series: [] };
  }

  // Server-enforced cooldown: check DB column first (0017), fall back to process map
  const now = Date.now();
  let dbCooldownActive = false;
  let dbCooldownRemainingSec = 0;

  const { data: prefRow, error: prefErr } = await supabase
    .from('user_library_preferences')
    .select('last_manual_series_refresh_at')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!prefErr && prefRow?.last_manual_series_refresh_at) {
    const elapsed = now - Date.parse(prefRow.last_manual_series_refresh_at as string);
    if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < MANUAL_REFRESH_COOLDOWN_MS) {
      dbCooldownActive = true;
      dbCooldownRemainingSec = Math.ceil((MANUAL_REFRESH_COOLDOWN_MS - elapsed) / 1000);
    }
  }

  const memElapsed = now - (manualRefreshTimestamps.get(user.id) ?? 0);
  if (dbCooldownActive || memElapsed < MANUAL_REFRESH_COOLDOWN_MS) {
    const remainingSec = dbCooldownActive
      ? dbCooldownRemainingSec
      : Math.ceil((MANUAL_REFRESH_COOLDOWN_MS - memElapsed) / 1000);
    return {
      ok: false,
      ready: true,
      cooldownRemainingSec: remainingSec,
      refreshed: 0,
      series: [],
    };
  }

  manualRefreshTimestamps.set(user.id, now);
  if (!prefErr) {
    await supabase
      .from('user_library_preferences')
      .upsert(
        {
          user_id: user.id,
          last_manual_series_refresh_at: new Date(now).toISOString(),
          updated_at: new Date(now).toISOString(),
        },
        { onConflict: 'user_id' },
      );
  }

  try {
    const res = await refreshSeriesChainsBySeedIds(verifiedSeeds);
    return {
      ok: res.ok,
      ready: res.ready,
      cooldownRemainingSec: Math.ceil(MANUAL_REFRESH_COOLDOWN_MS / 1000),
      refreshed: res.refreshed,
      series: res.series,
    };
  } catch {
    return {
      ok: false,
      ready: true,
      cooldownRemainingSec: Math.ceil(MANUAL_REFRESH_COOLDOWN_MS / 1000),
      refreshed: 0,
      series: [],
    };
  }
}

export async function getSeriesExtrasAction(rootAnilistId: number): Promise<{
  ok: boolean;
  items: SeriesExtraItem[];
}> {
  if (!Number.isInteger(rootAnilistId) || rootAnilistId <= 0) {
    return { ok: false, items: [] };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, items: [] };

  try {
    const admin = createAdminClient();
    const { data: members, error: memErr } = await admin
      .from('anime_series_members')
      .select('anilist_id, is_main_season')
      .eq('series_root_id', rootAnilistId);

    if (memErr || !members || members.length === 0) {
      return { ok: false, items: [] };
    }

    const memberIds = members.map((m) => m.anilist_id as number);
    // Verify the user actually owns at least one anime in this series
    const owned = await filterUserOwnedAnimeIds(supabase, user.id, memberIds);
    if (owned.length === 0) {
      return { ok: false, items: [] };
    }

    const mainSeasonIds = members
      .filter((m) => m.is_main_season)
      .map((m) => m.anilist_id as number);

    const items = await getAnimeExtrasByIds(
      mainSeasonIds.length > 0 ? mainSeasonIds : memberIds,
      mainSeasonIds,
    );

    return { ok: true, items };
  } catch {
    return { ok: false, items: [] };
  }
}
