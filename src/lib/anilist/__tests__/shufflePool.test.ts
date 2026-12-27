import { describe, expect, it, vi } from 'vitest';

const { mockFetch } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
}));

vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn,
}));

vi.stubGlobal('fetch', mockFetch);

import { getShufflePoolAnime } from '../client';

describe('getShufflePoolAnime error handling', () => {
  it('throws instead of returning an empty pool when all AniList requests fail', async () => {
    mockFetch.mockRejectedValue(new Error('AniList unreachable'));
    await expect(
      getShufflePoolAnime({ sort: 'desc', order_by: 'members' } as never, 'seed-1', 1, 18),
    ).rejects.toThrow();
  });
});
