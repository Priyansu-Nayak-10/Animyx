import { createAdminClient } from '@/lib/supabase/admin';
import { AniListError } from './client';
import {
  fetchSingleEntityWorksPage,
  isVoiceActorPrimary,
  MAX_ENTITY_PAGES,
  mergeEntityWorkItems,
  type EntityWorkItem,
  type EntityWorksSource,
} from './studios';

export const ENTITY_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const ENTITY_PENDING_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
// AniList limit is 30 req/min (1 every 2000ms). Spacing entity fetches at 3500ms (~17 req/min max)
// reserves ~13 req/min (~43% of budget) for /explore, /anime/[id], /calendar, and /updates.
export const ENTITY_RATE_SPACING_MS = 3500;
export const ENTITY_LEASE_MS = 25_000;
const DEFAULT_RATE_LIMIT_BACKOFF_MS = 30_000;

export type EntityTypeDb = 'studio' | 'creator';

export interface EntityWorksCacheRow {
  entity_type: EntityTypeDb;
  entity_id: number;
  works: EntityWorkItem[];
  total_works: number;
  is_finished: boolean;
  is_complete_list: boolean;
  works_updated_at: string | null;
  pending_works: EntityWorkItem[];
  pending_page: number;
  pending_source: EntityWorksSource | null;
  pending_has_next: boolean;
  pending_total: number;
  pending_started_at: string | null;
  fetch_lock_until: string | null;
  retry_after_until: string | null;
  last_error: string | null;
  updated_at: string;
}

export interface EntityWorksStepResult {
  works: EntityWorkItem[];
  isFinished: boolean;
  isCompleteList: boolean;
  totalWorks: number;
  isStale: boolean;
  isRefreshing: boolean;
  hasMoreToLoad: boolean;
  retryAfterMs?: number;
  error?: string;
}

export interface EntityWorksDeps {
  admin?: ReturnType<typeof createAdminClient>;
  fetchPage?: typeof fetchSingleEntityWorksPage;
  nowMs?: () => number;
}

export function toEntityTypeDb(kind: 'studios' | 'creators'): EntityTypeDb {
  return kind === 'studios' ? 'studio' : 'creator';
}

function isOlderThan(iso: string | null | undefined, ttlMs: number, now: number): boolean {
  if (!iso) return true;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return true;
  return now - ts >= ttlMs;
}

function getDefaultSource(
  entityType: EntityTypeDb,
  occupations: string[] = [],
): EntityWorksSource {
  if (entityType === 'studio') return 'studio';
  return isVoiceActorPrimary(occupations) ? 'character' : 'staff';
}

const SYNOPSIS_CUTOFF_MS = Date.parse('2026-12-24T15:50:00.000Z');

function needsSynopsisBackfill(
  works: EntityWorkItem[],
  worksUpdatedAt: string | null | undefined,
  now: number,
): boolean {
  if (now < SYNOPSIS_CUTOFF_MS) return false;
  if (works.length === 0 || !works.every((w) => !w.synopsis)) return false;
  if (!worksUpdatedAt) return true;
  const ts = Date.parse(worksUpdatedAt);
  return Number.isNaN(ts) || ts < SYNOPSIS_CUTOFF_MS;
}

export async function readCachedEntityWorks(
  kind: 'studios' | 'creators',
  id: number,
  deps: EntityWorksDeps = {},
): Promise<EntityWorksStepResult | null> {
  const admin = deps.admin ?? createAdminClient();
  const now = (deps.nowMs ?? Date.now)();
  const entityType = toEntityTypeDb(kind);

  const { data, error } = await admin
    .from('entity_works_cache')
    .select('*')
    .eq('entity_type', entityType)
    .eq('entity_id', id)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as EntityWorksCacheRow;

  if (row.is_finished) {
    const works = Array.isArray(row.works) ? row.works : [];
    const stale =
      isOlderThan(row.works_updated_at, ENTITY_CACHE_TTL_MS, now) ||
      needsSynopsisBackfill(works, row.works_updated_at, now);
    return {
      works,
      isFinished: true,
      isCompleteList: Boolean(row.is_complete_list),
      totalWorks: row.total_works || works.length,
      isStale: stale,
      isRefreshing: stale,
      hasMoreToLoad: stale,
    };
  }

  const pendingFresh = !isOlderThan(row.pending_started_at, ENTITY_PENDING_TTL_MS, now);
  const pendingWorks = pendingFresh && Array.isArray(row.pending_works) ? row.pending_works : [];
  if (pendingWorks.length === 0) return null;

  return {
    works: pendingWorks,
    isFinished: false,
    isCompleteList: false,
    totalWorks: row.pending_total || pendingWorks.length,
    isStale: false,
    isRefreshing: false,
    hasMoreToLoad: Boolean(row.pending_has_next),
  };
}

export async function stepEntityWorksLoad(
  params: {
    kind: 'studios' | 'creators';
    id: number;
    occupations?: string[];
  },
  deps: EntityWorksDeps = {},
): Promise<EntityWorksStepResult> {
  const admin = deps.admin ?? createAdminClient();
  const fetchPage = deps.fetchPage ?? fetchSingleEntityWorksPage;
  const now = (deps.nowMs ?? Date.now)();
  const nowIso = new Date(now).toISOString();
  const entityType = toEntityTypeDb(params.kind);

  const { data: rawRow } = await admin
    .from('entity_works_cache')
    .select('*')
    .eq('entity_type', entityType)
    .eq('entity_id', params.id)
    .maybeSingle();

  const row = (rawRow as EntityWorksCacheRow | null) ?? null;

  const goodWorks = Array.isArray(row?.works) ? row.works : [];
  const hasGoodSnapshot = Boolean(row?.is_finished);
  const isStale = hasGoodSnapshot
    ? isOlderThan(row?.works_updated_at, ENTITY_CACHE_TTL_MS, now) ||
      needsSynopsisBackfill(goodWorks, row?.works_updated_at, now)
    : false;

  // Fresh finished cache: serve directly from Supabase with zero AniList calls
  if (hasGoodSnapshot && !isStale) {
    return {
      works: goodWorks,
      isFinished: true,
      isCompleteList: Boolean(row?.is_complete_list),
      totalWorks: row?.total_works || goodWorks.length,
      isStale: false,
      isRefreshing: false,
      hasMoreToLoad: false,
    };
  }

  // Discard pending progress older than 24h
  const pendingExpired = row?.pending_started_at
    ? isOlderThan(row.pending_started_at, ENTITY_PENDING_TTL_MS, now)
    : false;

  let pendingWorks =
    !pendingExpired && Array.isArray(row?.pending_works) ? row.pending_works : [];
  const pendingPage = !pendingExpired && row?.pending_page ? row.pending_page : 0;
  const pendingSource: EntityWorksSource =
    !pendingExpired && row?.pending_source
      ? row.pending_source
      : getDefaultSource(entityType, params.occupations);

  // Acquire short per-entity lease so two users/instances don't fetch the same list simultaneously
  const { data: leaseAcquired, error: leaseErr } = await admin.rpc(
    'acquire_entity_fetch_lease',
    {
      p_entity_type: entityType,
      p_entity_id: params.id,
      p_lease_ms: ENTITY_LEASE_MS,
    },
  );

  if (leaseErr) {
    const visibleWorks = hasGoodSnapshot ? goodWorks : pendingWorks;
    return {
      works: visibleWorks,
      isFinished: hasGoodSnapshot,
      isCompleteList: hasGoodSnapshot ? Boolean(row?.is_complete_list) : false,
      totalWorks: hasGoodSnapshot ? (row?.total_works || goodWorks.length) : (row?.pending_total || pendingWorks.length),
      isStale,
      isRefreshing: false,
      hasMoreToLoad: false,
      error: "Can't reach the catalog cache right now. Please try again.",
    };
  }

  if (leaseAcquired === false) {
    const visibleWorks = hasGoodSnapshot ? goodWorks : pendingWorks;
    return {
      works: visibleWorks,
      isFinished: hasGoodSnapshot,
      isCompleteList: hasGoodSnapshot ? Boolean(row?.is_complete_list) : false,
      totalWorks: hasGoodSnapshot ? (row?.total_works || goodWorks.length) : (row?.pending_total || pendingWorks.length),
      isStale,
      isRefreshing: true,
      hasMoreToLoad: true,
      retryAfterMs: 2500,
    };
  }

  try {
    // Respect global AniList entity budget across all serverless instances
    const { data: slotRows, error: slotErr } = await admin.rpc(
      'acquire_anilist_entity_slot',
      { p_spacing_ms: ENTITY_RATE_SPACING_MS },
    );
    const slot = Array.isArray(slotRows) ? slotRows[0] : slotRows;

    if (slotErr) {
      await admin
        .from('entity_works_cache')
        .update({ fetch_lock_until: null, updated_at: nowIso })
        .eq('entity_type', entityType)
        .eq('entity_id', params.id);

      const visibleWorks = hasGoodSnapshot ? goodWorks : pendingWorks;
      return {
        works: visibleWorks,
        isFinished: hasGoodSnapshot,
        isCompleteList: hasGoodSnapshot ? Boolean(row?.is_complete_list) : false,
        totalWorks: hasGoodSnapshot ? (row?.total_works || goodWorks.length) : (row?.pending_total || pendingWorks.length),
        isStale,
        isRefreshing: false,
        hasMoreToLoad: false,
        error: "Can't reach AniList rate-limit state right now. Please try again.",
      };
    }

    if (!slot?.allowed) {
      await admin
        .from('entity_works_cache')
        .update({ fetch_lock_until: null, updated_at: nowIso })
        .eq('entity_type', entityType)
        .eq('entity_id', params.id);

      const waitMs = Math.max(500, Math.min(Number(slot?.wait_ms) || ENTITY_RATE_SPACING_MS, 30_000));
      const visibleWorks = hasGoodSnapshot ? goodWorks : pendingWorks;
      return {
        works: visibleWorks,
        isFinished: hasGoodSnapshot,
        isCompleteList: hasGoodSnapshot ? Boolean(row?.is_complete_list) : false,
        totalWorks: hasGoodSnapshot ? (row?.total_works || goodWorks.length) : (row?.pending_total || pendingWorks.length),
        isStale,
        isRefreshing: true,
        hasMoreToLoad: true,
        retryAfterMs: waitMs,
      };
    }

    const nextPage = pendingPage + 1;
    const pageRes = await fetchPage({
      source: pendingSource,
      id: params.id,
      page: nextPage,
    });

    // Creator VA fallback: if characterMedia page 1 is empty, switch to staffMedia from page 1 on next step
    if (
      entityType === 'creator' &&
      pendingSource === 'character' &&
      nextPage === 1 &&
      pageRes.works.length === 0 &&
      !pageRes.hasNextPage
    ) {
      await admin
        .from('entity_works_cache')
        .update({
          pending_works: [],
          pending_page: 0,
          pending_source: 'staff',
          pending_has_next: true,
          pending_total: 0,
          pending_started_at: row?.pending_started_at && !pendingExpired ? row.pending_started_at : nowIso,
          fetch_lock_until: null,
          last_error: null,
          updated_at: nowIso,
        })
        .eq('entity_type', entityType)
        .eq('entity_id', params.id);

      return {
        works: hasGoodSnapshot ? goodWorks : [],
        isFinished: hasGoodSnapshot,
        isCompleteList: hasGoodSnapshot ? Boolean(row?.is_complete_list) : false,
        totalWorks: hasGoodSnapshot ? (row?.total_works || goodWorks.length) : 0,
        isStale,
        isRefreshing: true,
        hasMoreToLoad: true,
      };
    }

    pendingWorks = mergeEntityWorkItems(pendingWorks, pageRes.works);
    const totalWorks = Math.max(pageRes.total || 0, pendingWorks.length);
    const finished = !pageRes.hasNextPage || nextPage >= MAX_ENTITY_PAGES;
    const completeList = !pageRes.hasNextPage;

    if (finished) {
      await admin
        .from('entity_works_cache')
        .update({
          works: pendingWorks,
          total_works: totalWorks,
          is_finished: true,
          is_complete_list: completeList,
          works_updated_at: nowIso,
          pending_works: [],
          pending_page: 0,
          pending_source: null,
          pending_has_next: false,
          pending_total: 0,
          pending_started_at: null,
          fetch_lock_until: null,
          retry_after_until: null,
          last_error: null,
          updated_at: nowIso,
        })
        .eq('entity_type', entityType)
        .eq('entity_id', params.id);

      return {
        works: pendingWorks,
        isFinished: true,
        isCompleteList: completeList,
        totalWorks,
        isStale: false,
        isRefreshing: false,
        hasMoreToLoad: false,
      };
    }

    // Save partial progress in pending_* without overwriting good works
    await admin
      .from('entity_works_cache')
      .update({
        pending_works: pendingWorks,
        pending_page: nextPage,
        pending_source: pendingSource,
        pending_has_next: true,
        pending_total: totalWorks,
        pending_started_at:
          row?.pending_started_at && !pendingExpired ? row.pending_started_at : nowIso,
        fetch_lock_until: null,
        last_error: null,
        updated_at: nowIso,
      })
      .eq('entity_type', entityType)
      .eq('entity_id', params.id);

    return {
      works: hasGoodSnapshot ? goodWorks : pendingWorks,
      isFinished: hasGoodSnapshot,
      isCompleteList: hasGoodSnapshot ? Boolean(row?.is_complete_list) : false,
      totalWorks: hasGoodSnapshot ? (row?.total_works || goodWorks.length) : totalWorks,
      isStale,
      isRefreshing: true,
      hasMoreToLoad: true,
      retryAfterMs: ENTITY_RATE_SPACING_MS,
    };
  } catch (err) {
    const isRateLimit = err instanceof AniListError && err.status === 429;
    const retryAfterMs =
      err instanceof AniListError && err.retryAfterMs
        ? err.retryAfterMs
        : isRateLimit
          ? DEFAULT_RATE_LIMIT_BACKOFF_MS
          : undefined;
    const errorMsg = isRateLimit
      ? 'AniList is busy right now. Please retry in a moment.'
      : "Can't reach AniList right now. Please try again.";

    const retryUntilIso = retryAfterMs ? new Date(now + retryAfterMs).toISOString() : null;
    if (retryUntilIso) {
      await admin
        .from('anilist_rate_limit_state')
        .update({ retry_after_until: retryUntilIso, updated_at: nowIso })
        .eq('id', 'global');
    }

    // Never overwrite good `works` or `is_finished` / `works_updated_at` on failure
    await admin
      .from('entity_works_cache')
      .update({
        fetch_lock_until: null,
        retry_after_until: retryUntilIso,
        last_error: errorMsg,
        ...(pendingExpired
          ? {
              pending_works: [],
              pending_page: 0,
              pending_source: null,
              pending_has_next: false,
              pending_total: 0,
              pending_started_at: null,
            }
          : {}),
        updated_at: nowIso,
      })
      .eq('entity_type', entityType)
      .eq('entity_id', params.id);

    return {
      works: hasGoodSnapshot ? goodWorks : pendingWorks,
      isFinished: hasGoodSnapshot,
      isCompleteList: hasGoodSnapshot ? Boolean(row?.is_complete_list) : false,
      totalWorks: hasGoodSnapshot ? (row?.total_works || goodWorks.length) : (row?.pending_total || pendingWorks.length),
      isStale,
      isRefreshing: false,
      hasMoreToLoad: false,
      retryAfterMs,
      error: errorMsg,
    };
  }
}
