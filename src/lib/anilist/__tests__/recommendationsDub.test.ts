import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn,
}));

import { getBatchAnimeRecommendations } from '../client';

describe('getBatchAnimeRecommendations dub support', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('requests idMal in BatchAnimeRecommendations and maps malId for useDubStatus', async () => {
    let sentQuery = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as { query?: string };
        sentQuery = body.query ?? '';
        return {
          ok: true,
          json: async () => ({
            data: {
              Page: {
                media: [
                  {
                    id: 1,
                    recommendations: {
                      nodes: [
                        {
                          mediaRecommendation: {
                            id: 20,
                            idMal: 20,
                            format: 'TV',
                            averageScore: 80,
                            episodes: 220,
                            genres: ['Action'],
                            status: 'FINISHED',
                            title: { english: 'Naruto', romaji: 'NARUTO' },
                            coverImage: { large: 'https://s4.anilist.co/naruto.jpg' },
                          },
                        },
                        {
                          mediaRecommendation: {
                            id: 11061,
                            idMal: null,
                            format: 'TV',
                            averageScore: 90,
                            episodes: 148,
                            genres: ['Adventure'],
                            status: 'FINISHED',
                            title: { english: 'Hunter x Hunter', romaji: 'HUNTER×HUNTER' },
                            coverImage: { large: 'https://s4.anilist.co/hxh.jpg' },
                          },
                        },
                      ],
                    },
                  },
                ],
              },
            },
          }),
        };
      }),
    );

    const recs = await getBatchAnimeRecommendations([1]);
    expect(sentQuery).toContain('idMal');
    expect(recs).toHaveLength(2);
    expect(recs[0].malId).toBe(20);
    expect(recs[1].malId).toBeNull();
  });
});
