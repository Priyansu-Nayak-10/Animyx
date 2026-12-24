import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ENTITY_CACHE_TTL_MS,
  stepEntityWorksLoad,
  type EntityWorksCacheRow,
} from '../entityWorksCache';
import { MAX_ENTITY_PAGES, type EntityWorkItem } from '../studios';
import { AniListError } from '../client';

const {
  mockGetStudiosAndCreators,
  mockCreateClient,
} = vi.hoisted(() => ({
  mockGetStudiosAndCreators: vi.fn(),
  mockCreateClient: vi.fn(),
}));

vi.mock('../features', () => ({
  getStudiosAndCreators: mockGetStudiosAndCreators,
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: mockCreateClient,
}));

import { getEntityWorksAction } from '@/lib/actions/studios';

function makeWork(id: number, characterNames: string[] = []): EntityWorkItem {
  return {
    id,
    malId: null,
    title: `Anime ${id}`,
    titleRomaji: `Anime ${id}`,
    image: '',
    banner: null,
    synopsis: '',
    score: 8.2,
    format: 'TV',
    episodes: 12,
    duration: 24,
    status: 'Finished',
    rawStatus: 'FINISHED',
    season: 'SPRING',
    year: 2024,
    startDate: { year: 2024, month: 4, day: 1 },
    genres: ['Action'],
    studios: [],
    nextEpisode: null,
    popularity: 10000 + id,
    characterNames,
  };
}

function createFakeAdmin(initialRow: Partial<EntityWorksCacheRow> | null = null) {
  let row: EntityWorksCacheRow | null = initialRow
    ? {
        entity_type: 'studio',
        entity_id: 1,
        works: [],
        total_works: 0,
        is_finished: false,
        is_complete_list: false,
        works_updated_at: null,
        pending_works: [],
        pending_page: 0,
        pending_source: null,
        pending_has_next: false,
        pending_total: 0,
        pending_started_at: null,
        fetch_lock_until: null,
        retry_after_until: null,
        last_error: null,
        updated_at: new Date().toISOString(),
        ...initialRow,
      }
    : null;

  const rateState = { retry_after_until: null as string | null };

  const admin = {
    rpc: vi.fn(async (fn: string) => {
      if (fn === 'acquire_entity_fetch_lease') {
        if (!row) {
          row = {
            entity_type: 'studio',
            entity_id: 1,
            works: [],
            total_works: 0,
            is_finished: false,
            is_complete_list: false,
            works_updated_at: null,
            pending_works: [],
            pending_page: 0,
            pending_source: null,
            pending_has_next: false,
            pending_total: 0,
            pending_started_at: null,
            fetch_lock_until: null,
            retry_after_until: null,
            last_error: null,
            updated_at: new Date().toISOString(),
          };
        }
        return { data: true, error: null };
      }
      if (fn === 'acquire_anilist_entity_slot') {
        return { data: [{ allowed: true, wait_ms: 0 }], error: null };
      }
      return { data: null, error: null };
    }),
    from: vi.fn((table: string) => {
      if (table === 'anilist_rate_limit_state') {
        return {
          update: vi.fn((patch: { retry_after_until?: string | null }) => ({
            eq: vi.fn(async () => {
              rateState.retry_after_until = patch.retry_after_until ?? null;
              return { error: null };
            }),
          })),
        };
      }
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn(async () => ({ data: row, error: null })),
            })),
          })),
        })),
        update: vi.fn((patch: Partial<EntityWorksCacheRow>) => ({
          eq: vi.fn(() => ({
            eq: vi.fn(async () => {
              if (row) {
                row = { ...row, ...patch };
              }
              return { error: null };
            }),
          })),
        })),
      };
    }),
    getRow: () => row,
    getRateState: () => rateState,
  };

  return admin;
}

describe('entityWorksCache Stage 2', () => {
  beforeEach(() => {
    mockGetStudiosAndCreators.mockReset();
    mockCreateClient.mockReset();
  });

  it('resumes from pending_page, deduplicates anime across pages, and promotes on finish', async () => {
    const now = Date.UTC(2026, 0, 2, 12, 0, 0);
    const admin = createFakeAdmin({
      entity_type: 'creator',
      entity_id: 99,
      pending_works: [makeWork(101, ['Hero'])],
      pending_page: 1,
      pending_source: 'character',
      pending_has_next: true,
      pending_total: 2,
      pending_started_at: new Date(now - 60_000).toISOString(),
    });

    const fetchPage = vi.fn().mockResolvedValueOnce({
      works: [makeWork(101, ['Hero (Young)']), makeWork(102, ['Rival'])],
      hasNextPage: false,
      total: 2,
    });

    const res = await stepEntityWorksLoad(
      { kind: 'creators', id: 99, occupations: ['Voice Actor'] },
      { admin: admin as never, fetchPage, nowMs: () => now },
    );

    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchPage).toHaveBeenCalledWith({
      source: 'character',
      id: 99,
      page: 2,
    });
    expect(res.isFinished).toBe(true);
    expect(res.isCompleteList).toBe(true);
    expect(res.works).toHaveLength(2);
    expect(res.works.find((w) => w.id === 101)?.characterNames).toEqual([
      'Hero',
      'Hero (Young)',
    ]);
    expect(admin.getRow()?.is_finished).toBe(true);
    expect(admin.getRow()?.pending_page).toBe(0);
  });

  it('marks 6-page cap as finished (fresh for 24h) with isCompleteList=false', async () => {
    const now = Date.UTC(2026, 0, 2, 12, 0, 0);
    const admin = createFakeAdmin({
      entity_type: 'studio',
      entity_id: 2,
      pending_works: [makeWork(1)],
      pending_page: MAX_ENTITY_PAGES - 1,
      pending_source: 'studio',
      pending_has_next: true,
      pending_total: 400,
      pending_started_at: new Date(now - 30_000).toISOString(),
    });

    const fetchPage = vi.fn().mockResolvedValueOnce({
      works: [makeWork(2)],
      hasNextPage: true,
      total: 400,
    });

    const stepRes = await stepEntityWorksLoad(
      { kind: 'studios', id: 2 },
      { admin: admin as never, fetchPage, nowMs: () => now },
    );

    expect(stepRes.isFinished).toBe(true);
    expect(stepRes.isCompleteList).toBe(false);
    expect(stepRes.hasMoreToLoad).toBe(false);

    // Subsequent visit within 24h must serve from Supabase with 0 AniList calls
    const cachedRes = await stepEntityWorksLoad(
      { kind: 'studios', id: 2 },
      { admin: admin as never, fetchPage, nowMs: () => now + 60_000 },
    );
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(cachedRes.isFinished).toBe(true);
    expect(cachedRes.isCompleteList).toBe(false);
    expect(cachedRes.works).toHaveLength(2);
  });

  it('never replaces a good list when a stale refresh fails or hits 429', async () => {
    const now = Date.UTC(2026, 0, 3, 12, 0, 0);
    const staleUpdatedAt = new Date(now - ENTITY_CACHE_TTL_MS - 60_000).toISOString();
    const goodWorks = [makeWork(55), makeWork(56)];

    const admin = createFakeAdmin({
      entity_type: 'studio',
      entity_id: 11,
      works: goodWorks,
      total_works: 2,
      is_finished: true,
      is_complete_list: true,
      works_updated_at: staleUpdatedAt,
    });

    const fetchPage = vi.fn().mockRejectedValueOnce(
      new AniListError('Rate limited', {
        operationName: 'StudioFullMedia',
        status: 429,
        retryAfterMs: 12_000,
      }),
    );

    const res = await stepEntityWorksLoad(
      { kind: 'studios', id: 11 },
      { admin: admin as never, fetchPage, nowMs: () => now },
    );

    expect(res.error).toBeTruthy();
    expect(res.works).toEqual(goodWorks);
    expect(res.isFinished).toBe(true);
    expect(res.isCompleteList).toBe(true);
    expect(admin.getRow()?.works).toEqual(goodWorks);
    expect(admin.getRow()?.works_updated_at).toBe(staleUpdatedAt);
    expect(admin.getRateState().retry_after_until).toBe(
      new Date(now + 12_000).toISOString(),
    );
  });

  it('discards pending progress older than 24h and restarts from page 1', async () => {
    const now = Date.UTC(2026, 0, 4, 12, 0, 0);
    const admin = createFakeAdmin({
      entity_type: 'studio',
      entity_id: 7,
      pending_works: [makeWork(999)],
      pending_page: 4,
      pending_source: 'studio',
      pending_has_next: true,
      pending_total: 200,
      pending_started_at: new Date(now - ENTITY_CACHE_TTL_MS - 1000).toISOString(),
    });

    const fetchPage = vi.fn().mockResolvedValueOnce({
      works: [makeWork(10)],
      hasNextPage: false,
      total: 1,
    });

    const res = await stepEntityWorksLoad(
      { kind: 'studios', id: 7 },
      { admin: admin as never, fetchPage, nowMs: () => now },
    );

    expect(fetchPage).toHaveBeenCalledWith({
      source: 'studio',
      id: 7,
      page: 1,
    });
    expect(res.works.map((w) => w.id)).toEqual([10]);
  });

  it('allows followed entities and rejects arbitrary IDs without calling AniList', async () => {
    mockGetStudiosAndCreators.mockResolvedValue({
      studios: [{ id: 1, occupations: ['Animation Studio'] }],
      creators: [],
    });

    // Unauthenticated user requesting arbitrary ID 999999 -> rejected
    mockCreateClient.mockResolvedValueOnce({
      auth: { getUser: async () => ({ data: { user: null } }) },
    });
    const rejected = await getEntityWorksAction({ kind: 'studios', id: 999999 });
    expect(rejected.error).toBe('Studio or creator not found in Explore');
    expect(rejected.works).toEqual([]);

    // Authenticated user who followed studio 555 -> passes allowlist
    mockCreateClient.mockResolvedValueOnce({
      auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: 'follow-1' } }),
              }),
            }),
          }),
        }),
      }),
    });

    // Verify allowlist passes for followed ID (fails only at createAdminClient if env absent, not allowlist)
    const { resolveAllowedEntity } = await import('@/lib/actions/studios');
    const allowedCheck = await resolveAllowedEntity({ kind: 'studios', id: 555 });
    expect(allowedCheck.allowed).toBe(true);
  });
});
