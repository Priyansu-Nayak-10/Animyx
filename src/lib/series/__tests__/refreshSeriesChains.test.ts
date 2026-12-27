import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetAnimeChainRelationsByIds = vi.fn();
const mockAdminFrom = vi.fn();
const mockAdminRpc = vi.fn();
const mockCreateClient = vi.fn();

vi.mock('@/lib/anilist/client', () => ({
  getAnimeChainRelationsByIds: (...args: unknown[]) =>
    mockGetAnimeChainRelationsByIds(...args),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (...args: unknown[]) => mockAdminFrom(...args),
    rpc: (...args: unknown[]) => mockAdminRpc(...args),
  }),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => mockCreateClient(),
}));

import { refreshSeriesChainsBySeedIds } from '../repository';
import { refreshUserCompletedSeriesAction } from '@/lib/actions/series';

function makeChainNode(id: number) {
  return {
    id,
    titleEnglish: `Anime ${id}`,
    titleRomaji: `Anime ${id}`,
    format: 'TV',
    rawStatus: 'FINISHED',
    episodes: 12,
    year: 2024,
    startDate: { year: 2024, month: 1, day: 1 },
    imageUrl: `https://img.example/${id}.jpg`,
    relationsComplete: true,
    edges: [],
  };
}

function setupEmptySeriesTables() {
  mockAdminFrom.mockImplementation((table: string) => {
    if (table === 'anime_series_members') {
      return {
        select: () => ({
          in: async () => ({ data: [], error: null }),
        }),
      };
    }
    if (table === 'anime_series') {
      return {
        select: () => ({
          in: () => {
            const chain = {
              neq: () => ({
                gt: async () => ({ data: [], error: null }),
              }),
              then: (resolve: (val: { data: unknown[]; error: null }) => void) =>
                Promise.resolve({ data: [], error: null }).then(resolve),
            };
            return chain;
          },
        }),
        upsert: async () => ({ error: null }),
        delete: () => ({
          in: () => ({
            neq: async () => ({ error: null }),
          }),
        }),
      };
    }
    return {
      select: () => ({ in: async () => ({ data: [], error: null }) }),
    };
  });
  mockAdminRpc.mockResolvedValue({ error: null });
}

describe('batched series refresh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptySeriesTables();
  });

  it('processes all seeds beyond 20 in safe batches', async () => {
    const seeds = Array.from({ length: 25 }, (_, i) => i + 1);
    mockGetAnimeChainRelationsByIds.mockImplementation(async (ids: number[]) =>
      ids.map((id) => makeChainNode(id)),
    );

    const res = await refreshSeriesChainsBySeedIds(seeds, { batchSize: 20 });

    expect(res.ok).toBe(true);
    expect(res.ready).toBe(true);
    expect(res.failed).toBe(0);
    expect(res.refreshed).toBe(25);
    expect(res.series).toHaveLength(25);
    const fetchedIds = mockGetAnimeChainRelationsByIds.mock.calls.flatMap(
      (args) => args[0] as number[],
    );
    expect(new Set(fetchedIds).size).toBe(25);
  });

  it('reports partial failures honestly when a batch fails', async () => {
    const seeds = Array.from({ length: 25 }, (_, i) => i + 100);
    mockGetAnimeChainRelationsByIds.mockImplementation(async (ids: number[]) => {
      if (ids.some((id) => id >= 120)) {
        throw new Error('AniList 429');
      }
      return ids.map((id) => makeChainNode(id));
    });

    const res = await refreshSeriesChainsBySeedIds(seeds, { batchSize: 20 });

    expect(res.ready).toBe(true);
    expect(res.ok).toBe(false);
    expect(res.refreshed).toBe(20);
    expect(res.failed).toBe(5);
    expect(res.series).toHaveLength(20);
  });

  it('allows later batches of the same refresh via continuationToken without cooldown block', async () => {
    let lastRefreshIso: string | null = null;
    const userId = 'user-batch-1';

    mockCreateClient.mockResolvedValue({
      auth: {
        getUser: async () => ({ data: { user: { id: userId } } }),
      },
      from: (table: string) => {
        if (table === 'library_entries') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  order: () => ({
                    range: async () => ({
                      data: [{ anilist_id: 1 }, { anilist_id: 2 }],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'user_library_preferences') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: lastRefreshIso
                    ? { last_manual_series_refresh_at: lastRefreshIso }
                    : null,
                  error: null,
                }),
              }),
            }),
            upsert: async (row: { last_manual_series_refresh_at?: string }) => {
              lastRefreshIso = row.last_manual_series_refresh_at ?? lastRefreshIso;
              return { error: null };
            },
          };
        }
        return {};
      },
    });

    mockGetAnimeChainRelationsByIds.mockImplementation(async (ids: number[]) =>
      ids.map((id) => makeChainNode(id)),
    );

    const first = await refreshUserCompletedSeriesAction([1]);
    expect(first.ok).toBe(true);
    expect(first.refreshed).toBe(1);
    expect(first.continuationToken).toBeTruthy();

    // Subsequent batch with continuationToken succeeds despite 5-min cooldown
    const second = await refreshUserCompletedSeriesAction([2], {
      continuationToken: first.continuationToken,
    });
    expect(second.ok).toBe(true);
    expect(second.refreshed).toBe(1);

    // Starting a brand-new refresh without continuationToken is blocked by cooldown
    const blocked = await refreshUserCompletedSeriesAction([1]);
    expect(blocked.ok).toBe(false);
    expect(blocked.cooldownRemainingSec).toBeGreaterThan(0);
  });
});
