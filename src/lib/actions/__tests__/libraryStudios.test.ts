import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockGetUser,
  mockUserFrom,
  mockGetAnimeByIds,
  mockGetAnimeDetail,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockUserFrom: vi.fn(),
  mockGetAnimeByIds: vi.fn(),
  mockGetAnimeDetail: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    from: mockUserFrom,
  }),
}));

vi.mock('@/lib/anilist/client', () => ({
  getAnimeByIds: mockGetAnimeByIds,
  getAnimeDetail: mockGetAnimeDetail,
}));

vi.mock('@/lib/notifications/watchState', () => ({
  seedAnimeWatchState: vi.fn(),
  seedKnownSequelsForAnime: vi.fn(),
}));

import { backfillMissingSnapshotsAction, upsertLibraryEntryAction } from '../library';

describe('library studio persistence', () => {
  beforeEach(() => {
    mockGetUser.mockReset();
    mockUserFrom.mockReset();
    mockGetAnimeByIds.mockReset();
    mockGetAnimeDetail.mockReset();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
  });

  it('saves studios on new entries from snapshot', async () => {
    let upsertedPayload: Record<string, unknown> | null = null;
    mockUserFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null }),
          }),
        }),
      }),
      upsert: (payload: Record<string, unknown>) => {
        upsertedPayload = payload;
        return {
          select: () => ({
            single: async () => ({ data: payload, error: null }),
          }),
        };
      },
    }));

    const res = await upsertLibraryEntryAction({
      anilist_id: 21,
      status: 'watching',
      snapshot: {
        title: 'One Piece',
        image_url: 'https://img.test/op.jpg',
        format: 'TV',
        episodes_total: 1100,
        score: 8.7,
        genres: ['Action'],
        studios: ['Toei Animation'],
        airing_status: 'Airing',
      },
    });

    expect(res.error).toBeUndefined();
    expect(upsertedPayload).toMatchObject({
      anilist_id: 21,
      studios: ['Toei Animation'],
    });
  });

  it('preserves existing studios when incoming snapshot has empty or missing studios', async () => {
    let upsertedPayload: Record<string, unknown> | null = null;
    mockUserFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                mal_id: 21,
                rating: 9,
                tags: ['Peak'],
                notes: null,
                notify_episodes: true,
                started_at: '2026-01-01T00:00:00Z',
                completed_at: null,
                title: 'One Piece',
                image_url: 'https://img.test/op.jpg',
                format: 'TV',
                episodes_total: 1100,
                duration_minutes: 24,
                score: 8.7,
                genres: ['Action'],
                studios: ['Toei Animation'],
                airing_status: 'Airing',
                synopsis: 'Pirates',
                year: 1999,
              },
            }),
          }),
        }),
      }),
      upsert: (payload: Record<string, unknown>) => {
        upsertedPayload = payload;
        return {
          select: () => ({
            single: async () => ({ data: payload, error: null }),
          }),
        };
      },
    }));

    const res = await upsertLibraryEntryAction({
      anilist_id: 21,
      status: 'completed',
      snapshot: {
        title: 'One Piece',
        studios: [],
        airing_status: 'Finished',
      },
    });

    expect(res.error).toBeUndefined();
    expect(upsertedPayload).toMatchObject({
      status: 'completed',
      studios: ['Toei Animation'],
      tags: ['Peak'],
      rating: 9,
    });
  });

  it('writes studios to library_entries but omits studios from release_follows during backfill', async () => {
    const libUpdates: Array<Record<string, unknown>> = [];
    const followUpdates: Array<Record<string, unknown>> = [];

    mockGetAnimeByIds.mockResolvedValue([
      {
        id: 100,
        malId: 100,
        title: 'Test Anime',
        titleRomaji: 'Test Anime',
        image: 'https://img.test/100.jpg',
        banner: null,
        synopsis: 'Desc',
        score: 8.1,
        episodes: 12,
        duration: 24,
        status: 'Finished',
        rawStatus: 'FINISHED',
        format: 'TV',
        genres: ['Drama'],
        studios: ['MAPPA'],
        season: 'SPRING',
        year: 2024,
        startDate: null,
        nextEpisode: null,
      },
    ]);

    mockUserFrom.mockImplementation((table: string) => ({
      update: (payload: Record<string, unknown>) => {
        if (table === 'library_entries') libUpdates.push(payload);
        if (table === 'release_follows') followUpdates.push(payload);
        return {
          eq: () => ({
            eq: () => ({
              is: async () => ({ error: null }),
            }),
          }),
        };
      },
    }));

    const res = await backfillMissingSnapshotsAction([100]);
    expect(res.updated).toHaveLength(1);
    expect(libUpdates[0]).toHaveProperty('studios', ['MAPPA']);
    expect(followUpdates[0]).not.toHaveProperty('studios');
  });
});
