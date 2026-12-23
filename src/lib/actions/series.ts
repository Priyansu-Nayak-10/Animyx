'use server';

import { createClient } from '@/lib/supabase/server';
import {
  buildAndPersistSeriesBatch,
  readSeriesForAnimeIds,
  refreshSeriesChainsBySeedIds,
} from '@/lib/series/repository';
import type { ClientSeriesInfo } from '@/lib/series/types';

const MANUAL_REFRESH_COOLDOWN_MS = 5 * 60 * 1000;
const manualRefreshTimestamps = new Map<string, number>();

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
    return await readSeriesForAnimeIds(anilistIds);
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
    return await buildAndPersistSeriesBatch(anilistIds);
  } catch {
    return { ok: false, ready: true, built: 0, series: [] };
  }
}

export async function getUserStackStateAction(): Promise<{
  ready: boolean;
  stackSeasons: boolean | null;
  excludedIds: number[];
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ready: false, stackSeasons: null, excludedIds: [] };

  try {
    const [prefRes, overridesRes] = await Promise.all([
      supabase
        .from('user_library_preferences')
        .select('stack_seasons')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('user_series_overrides')
        .select('anilist_id')
        .eq('user_id', user.id)
        .eq('excluded_from_stack', true),
    ]);

    if (prefRes.error || overridesRes.error) {
      return { ready: false, stackSeasons: null, excludedIds: [] };
    }

    const stackSeasons =
      typeof prefRes.data?.stack_seasons === 'boolean'
        ? prefRes.data.stack_seasons
        : null;
    const excludedIds = (overridesRes.data ?? [])
      .map((r) => r.anilist_id as number)
      .filter((id) => Number.isInteger(id) && id > 0);

    return { ready: true, stackSeasons, excludedIds };
  } catch {
    return { ready: false, stackSeasons: null, excludedIds: [] };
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

  const now = Date.now();
  const lastAt = manualRefreshTimestamps.get(user.id) ?? 0;
  const elapsed = now - lastAt;
  if (elapsed < MANUAL_REFRESH_COOLDOWN_MS) {
    const remainingSec = Math.ceil((MANUAL_REFRESH_COOLDOWN_MS - elapsed) / 1000);
    return {
      ok: false,
      ready: true,
      cooldownRemainingSec: remainingSec,
      refreshed: 0,
      series: [],
    };
  }

  manualRefreshTimestamps.set(user.id, now);
  try {
    const res = await refreshSeriesChainsBySeedIds(seedIds);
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
