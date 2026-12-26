import { describe, expect, it, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { buildDiscoverCacheKey } from '@/lib/anilist/discover';

const { mockDiscoverAnime } = vi.hoisted(() => ({
  mockDiscoverAnime: vi.fn(),
}));

vi.mock('@/lib/anilist/discover', async () => {
  const actual = await vi.importActual<typeof import('@/lib/anilist/discover')>(
    '@/lib/anilist/discover',
  );
  return {
    ...actual,
    discoverAnime: mockDiscoverAnime,
  };
});

import { GET } from '../route';

describe('discover cache key canonicalization', () => {
  beforeEach(() => {
    mockDiscoverAnime.mockReset();
  });

  it('produces identical cache keys regardless of parameter order, whitespace, or unknown params', () => {
    const a = new URLSearchParams('year=2025&q=%20Frieren%20&genres=Fantasy&utm_source=x');
    const b = new URLSearchParams('genres=Fantasy&q=Frieren&year=2025&page=1&foo=bar');
    const c = new URLSearchParams('page=0&q=Frieren&year=2025&genres=Fantasy');

    expect(buildDiscoverCacheKey(a)).toBe(buildDiscoverCacheKey(b));
    expect(buildDiscoverCacheKey(b)).toBe(buildDiscoverCacheKey(c));
    expect(buildDiscoverCacheKey(a)).toBe(
      'discover:genres=Fantasy&page=1&q=Frieren&year=2025',
    );
  });

  it('serves cached response for reordered or noisy query params with identical results', async () => {
    const payload = {
      mode: 'exact',
      items: [{ id: 154587, title: 'Frieren' }],
      currentPage: 1,
      totalPages: 1,
      totalCount: 1,
      hasNextPage: false,
    };
    mockDiscoverAnime.mockResolvedValue(payload);

    const res1 = await GET(
      new NextRequest('http://localhost/api/discover?q=Frieren&year=2024&utm=1'),
    );
    const res2 = await GET(
      new NextRequest('http://localhost/api/discover?year=2024&q=%20Frieren%20&page=1&fbclid=2'),
    );

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(await res1.json()).toEqual(payload);
    expect(await res2.json()).toEqual(payload);
    expect(mockDiscoverAnime).toHaveBeenCalledTimes(1);
  });
});
