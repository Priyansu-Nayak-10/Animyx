import { createAdminClient } from '@/lib/supabase/admin';
import { fetchAllSupabaseRows } from '@/lib/supabase/pagination';
import { getAnimeChainRelationsByIds } from '@/lib/anilist/client';
import { buildSeriesChains } from './chainBuilder';
import type {
  BuiltSeriesChain,
  ClientSeriesInfo,
  SeriesMemberRecord,
} from './types';
import type { AniListMediaStatus } from '@/lib/anilist/types';

const ONGOING_REFRESH_MS = 24 * 60 * 60 * 1000; // 1 day
const FINISHED_REFRESH_MIN_DAYS = 14;
const FINISHED_REFRESH_MAX_DAYS = 30;
const ERROR_RETRY_MS = 6 * 60 * 60 * 1000; // 6 hours
const OVERSIZED_RETRY_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  if (err.code === '42P01' || err.code === 'PGRST205') return true;
  const msg = (err.message || '').toLowerCase();
  return msg.includes('does not exist') || msg.includes('could not find the table');
}

function computeNextRefreshIso(chain: BuiltSeriesChain, nowMs = Date.now()): string {
  if (chain.chainStatus === 'oversized') {
    return new Date(nowMs + OVERSIZED_RETRY_MS).toISOString();
  }
  if (chain.chainStatus === 'incomplete' || chain.chainStatus === 'error') {
    return new Date(nowMs + ERROR_RETRY_MS).toISOString();
  }
  if (chain.hasOngoing) {
    return new Date(nowMs + ONGOING_REFRESH_MS).toISOString();
  }
  // Stagger finished series between 14 and 30 days deterministically by root ID
  const span = FINISHED_REFRESH_MAX_DAYS - FINISHED_REFRESH_MIN_DAYS + 1;
  const days = FINISHED_REFRESH_MIN_DAYS + (Math.abs(chain.rootAnilistId) % span);
  return new Date(nowMs + days * 24 * 60 * 60 * 1000).toISOString();
}

export interface ReadSeriesResult {
  ready: boolean;
  series: ClientSeriesInfo[];
  /** Seed IDs already recorded as oversized/incomplete/error with a future next_refresh_at. */
  deferredIds: number[];
}

export async function readSeriesForAnimeIds(anilistIds: number[]): Promise<ReadSeriesResult> {
  const unique = Array.from(
    new Set(anilistIds.filter((id) => Number.isInteger(id) && id > 0)),
  );
  if (unique.length === 0) {
    return { ready: true, series: [], deferredIds: [] };
  }

  const admin = createAdminClient();

  const { data: memberHits, error: memberErr } = await admin
    .from('anime_series_members')
    .select('anilist_id, series_root_id')
    .in('anilist_id', unique);

  if (memberErr) {
    if (isMissingTableError(memberErr)) {
      return { ready: false, series: [], deferredIds: [] };
    }
    return { ready: true, series: [], deferredIds: [] };
  }

  const rootIds = Array.from(
    new Set((memberHits ?? []).map((row) => row.series_root_id as number)),
  );
  const foundMemberIds = new Set((memberHits ?? []).map((row) => row.anilist_id as number));
  const unmatchedIds = unique.filter((id) => !foundMemberIds.has(id));

  let deferredIds: number[] = [];
  if (unmatchedIds.length > 0) {
    const nowIso = new Date().toISOString();
    const { data: statusRows } = await admin
      .from('anime_series')
      .select('root_anilist_id, chain_status, next_refresh_at')
      .in('root_anilist_id', unmatchedIds)
      .neq('chain_status', 'complete')
      .gt('next_refresh_at', nowIso);

    deferredIds = (statusRows ?? []).map((row) => row.root_anilist_id as number);
  }

  if (rootIds.length === 0) {
    return { ready: true, series: [], deferredIds };
  }

  const [seriesRes, allMembersRes] = await Promise.all([
    admin
      .from('anime_series')
      .select('root_anilist_id, title, chain_status, has_ongoing, released_season_count')
      .in('root_anilist_id', rootIds)
      .eq('chain_status', 'complete'),
    fetchAllSupabaseRows<Record<string, unknown>>((from, to) =>
      admin
        .from('anime_series_members')
        .select(
          'series_root_id, anilist_id, title, format, raw_status, episodes, year, start_date_key, image_url, position, is_main_season',
        )
        .in('series_root_id', rootIds)
        .order('series_root_id', { ascending: true })
        .order('position', { ascending: true })
        .order('anilist_id', { ascending: true })
        .range(from, to),
    ),
  ]);

  if (seriesRes.error || allMembersRes.error) {
    return { ready: true, series: [], deferredIds };
  }

  const membersByRoot = new Map<number, SeriesMemberRecord[]>();
  for (const row of allMembersRes.data ?? []) {
    const rootId = row.series_root_id as number;
    const list = membersByRoot.get(rootId) ?? [];
    list.push({
      anilist_id: row.anilist_id as number,
      title: String(row.title ?? ''),
      format: (row.format as string | null) ?? null,
      raw_status: (row.raw_status as AniListMediaStatus | null) ?? null,
      episodes: typeof row.episodes === 'number' ? row.episodes : null,
      year: typeof row.year === 'number' ? row.year : null,
      start_date_key: typeof row.start_date_key === 'number' ? row.start_date_key : null,
      image_url: (row.image_url as string | null) ?? null,
      position: row.position as number,
      is_main_season: Boolean(row.is_main_season),
    });
    membersByRoot.set(rootId, list);
  }

  const series: ClientSeriesInfo[] = [];
  for (const s of seriesRes.data ?? []) {
    const rootId = s.root_anilist_id as number;
    series.push({
      rootAnilistId: rootId,
      title: String(s.title ?? ''),
      hasOngoing: Boolean(s.has_ongoing),
      releasedSeasonCount:
        typeof s.released_season_count === 'number' ? s.released_season_count : 0,
      members: membersByRoot.get(rootId) ?? [],
    });
  }

  return { ready: true, series, deferredIds };
}

async function saveBuiltSeriesChain(
  chain: BuiltSeriesChain,
): Promise<{ saved: boolean; error?: string }> {
  const admin = createAdminClient();
  const nowMs = Date.now();
  const nextRefreshAt = computeNextRefreshIso(chain, nowMs);

  // Never insert members unless the chain is complete
  if (chain.chainStatus !== 'complete') {
    const statusRows = chain.seedIds.map((seedId) => ({
      root_anilist_id: seedId,
      title: chain.title,
      chain_status: chain.chainStatus,
      has_ongoing: false,
      member_count: 0,
      released_season_count: 0,
      last_refreshed_at: new Date(nowMs).toISOString(),
      next_refresh_at: nextRefreshAt,
    }));

    const { error } = await admin
      .from('anime_series')
      .upsert(statusRows, { onConflict: 'root_anilist_id' });

    if (error) {
      return { saved: false, error: error.message };
    }
    return { saved: true };
  }

  const { error } = await admin.rpc('replace_anime_series_chain', {
    p_root_anilist_id: chain.rootAnilistId,
    p_title: chain.title,
    p_has_ongoing: chain.hasOngoing,
    p_released_season_count: chain.releasedSeasonCount,
    p_next_refresh_at: nextRefreshAt,
    p_members: chain.members,
  });

  if (error) {
    return { saved: false, error: error.message };
  }

  // Clean up any stale non-complete marker rows previously saved under seed IDs
  const cleanupIds = chain.members
    .map((m) => m.anilist_id)
    .filter((id) => id !== chain.rootAnilistId);
  if (cleanupIds.length > 0) {
    await admin
      .from('anime_series')
      .delete()
      .in('root_anilist_id', cleanupIds)
      .neq('chain_status', 'complete');
  }

  return { saved: true };
}

export async function buildAndPersistSeriesBatch(
  seedIds: number[],
): Promise<{
  ok: boolean;
  ready: boolean;
  built: number;
  series: ClientSeriesInfo[];
}> {
  const unique = Array.from(
    new Set(seedIds.filter((id) => Number.isInteger(id) && id > 0)),
  ).slice(0, 12);
  if (unique.length === 0) {
    return { ok: true, ready: true, built: 0, series: [] };
  }

  // Probe readiness before spending AniList requests
  const existing = await readSeriesForAnimeIds(unique);
  if (!existing.ready) {
    return { ok: false, ready: false, built: 0, series: [] };
  }

  const alreadyCompleteIds = new Set<number>();
  for (const s of existing.series) {
    for (const m of s.members) alreadyCompleteIds.add(m.anilist_id);
  }
  const deferredSet = new Set(existing.deferredIds);
  const toBuild = unique.filter((id) => !alreadyCompleteIds.has(id) && !deferredSet.has(id));

  if (toBuild.length === 0) {
    return { ok: true, ready: true, built: 0, series: existing.series };
  }

  const chains = await buildSeriesChains(toBuild, (ids) =>
    getAnimeChainRelationsByIds(ids),
  );

  const savedSeries: ClientSeriesInfo[] = [...existing.series];
  let builtCount = 0;

  for (const chain of chains) {
    const res = await saveBuiltSeriesChain(chain);
    if (!res.saved) continue;
    builtCount += 1;
    if (chain.chainStatus === 'complete') {
      savedSeries.push({
        rootAnilistId: chain.rootAnilistId,
        title: chain.title,
        hasOngoing: chain.hasOngoing,
        releasedSeasonCount: chain.releasedSeasonCount,
        members: chain.members,
      });
    }
  }

  return { ok: true, ready: true, built: builtCount, series: savedSeries };
}

export async function refreshSeriesChainsBySeedIds(
  seedIds: number[],
  options: { batchSize?: number } = {},
): Promise<{
  ok: boolean;
  ready: boolean;
  refreshed: number;
  failed: number;
  series: ClientSeriesInfo[];
}> {
  const unique = Array.from(
    new Set(seedIds.filter((id) => Number.isInteger(id) && id > 0)),
  );

  if (unique.length === 0) {
    return { ok: true, ready: true, refreshed: 0, failed: 0, series: [] };
  }

  const existing = await readSeriesForAnimeIds(unique);
  if (!existing.ready) {
    return { ok: false, ready: false, refreshed: 0, failed: unique.length, series: [] };
  }

  const mergedByRoot = new Map<number, ClientSeriesInfo>();
  const existingAnimeIds = new Set<number>();
  for (const s of existing.series) {
    mergedByRoot.set(s.rootAnilistId, s);
    for (const m of s.members) existingAnimeIds.add(m.anilist_id);
  }

  const batchSize = Math.max(1, Math.min(20, options.batchSize ?? 20));
  let refreshed = 0;
  let failed = 0;

  for (let i = 0; i < unique.length; i += batchSize) {
    const chunk = unique.slice(i, i + batchSize);
    let chains: BuiltSeriesChain[];
    try {
      chains = await buildSeriesChains(chunk, (ids) =>
        getAnimeChainRelationsByIds(ids, 0),
      );
    } catch {
      failed += chunk.length;
      continue;
    }

    for (const chain of chains) {
      if (chain.chainStatus === 'error' || chain.chainStatus === 'incomplete') {
        failed += 1;
        // Preserve existing complete chains rather than overwriting them on transient errors
        const touchesComplete = chain.seedIds.some((id) => existingAnimeIds.has(id));
        if (chain.chainStatus === 'incomplete' && !touchesComplete) {
          await saveBuiltSeriesChain(chain);
        }
        continue;
      }

      const res = await saveBuiltSeriesChain(chain);
      if (!res.saved) {
        failed += 1;
        continue;
      }

      refreshed += 1;
      if (chain.chainStatus === 'complete') {
        mergedByRoot.set(chain.rootAnilistId, {
          rootAnilistId: chain.rootAnilistId,
          title: chain.title,
          hasOngoing: chain.hasOngoing,
          releasedSeasonCount: chain.releasedSeasonCount,
          members: chain.members,
        });
      }
    }
  }

  return {
    ok: failed === 0,
    ready: true,
    refreshed,
    failed,
    series: Array.from(mergedByRoot.values()),
  };
}

/**
 * Daily background refresh for shared series:
 * - Checks all due ongoing/upcoming series (up to 20 per run)
 * - Checks up to 10 stalest due finished series so newly announced sequels are discovered.
 */
export async function refreshDueSeriesForCron(): Promise<{
  ready: boolean;
  ongoingChecked: number;
  finishedChecked: number;
  updated: number;
}> {
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const [ongoingRes, finishedRes] = await Promise.all([
    admin
      .from('anime_series')
      .select('root_anilist_id')
      .eq('chain_status', 'complete')
      .eq('has_ongoing', true)
      .lte('next_refresh_at', nowIso)
      .order('next_refresh_at', { ascending: true })
      .limit(20),
    admin
      .from('anime_series')
      .select('root_anilist_id')
      .eq('chain_status', 'complete')
      .eq('has_ongoing', false)
      .lte('next_refresh_at', nowIso)
      .order('next_refresh_at', { ascending: true })
      .limit(10),
  ]);

  if (ongoingRes.error || finishedRes.error) {
    if (isMissingTableError(ongoingRes.error) || isMissingTableError(finishedRes.error)) {
      return { ready: false, ongoingChecked: 0, finishedChecked: 0, updated: 0 };
    }
    return { ready: true, ongoingChecked: 0, finishedChecked: 0, updated: 0 };
  }

  const ongoingIds = (ongoingRes.data ?? []).map((r) => r.root_anilist_id as number);
  const finishedIds = (finishedRes.data ?? []).map((r) => r.root_anilist_id as number);
  const allSeeds = Array.from(new Set([...ongoingIds, ...finishedIds]));

  if (allSeeds.length === 0) {
    return { ready: true, ongoingChecked: 0, finishedChecked: 0, updated: 0 };
  }

  const chains = await buildSeriesChains(allSeeds, (ids) =>
    getAnimeChainRelationsByIds(ids, 0),
  );

  let updated = 0;
  for (const chain of chains) {
    const saved = await saveBuiltSeriesChain(chain);
    if (saved.saved) updated += 1;
  }

  return {
    ready: true,
    ongoingChecked: ongoingIds.length,
    finishedChecked: finishedIds.length,
    updated,
  };
}

