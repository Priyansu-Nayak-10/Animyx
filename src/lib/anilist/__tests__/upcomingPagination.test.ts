import { describe, expect, it } from 'vitest';
import { paginateUpcomingPool } from '@/lib/anilist/client';
import type { Anime } from '@/lib/anilist/types';

function makeUpcoming(id: number): Anime {
  return {
    id,
    malId: id * 10,
    title: `Upcoming #${id}`,
    titleRomaji: `Upcoming #${id}`,
    image: '',
    banner: null,
    format: 'TV',
    episodes: null,
    duration: null,
    score: null,
    genres: [],
    status: 'Not yet aired',
    rawStatus: 'NOT_YET_RELEASED',
    synopsis: '',
    season: null,
    year: 2027,
    studios: [],
    startDate: { year: 2027, month: 1, day: 1 },
    nextEpisode: null,
  };
}

describe('paginateUpcomingPool', () => {
  it('computes exact totalPages, totalItems, and last page from the real pool', () => {
    const pool = Array.from({ length: 40 }, (_, i) => makeUpcoming(i + 1));

    const p1 = paginateUpcomingPool(pool, 1, 18);
    expect(p1.currentPage).toBe(1);
    expect(p1.totalPages).toBe(3);
    expect(p1.totalItems).toBe(40);
    expect(p1.hasNextPage).toBe(true);
    expect(p1.items).toHaveLength(18);

    const p3 = paginateUpcomingPool(pool, 3, 18);
    expect(p3.currentPage).toBe(3);
    expect(p3.totalPages).toBe(3);
    expect(p3.hasNextPage).toBe(false);
    expect(p3.items.map((a) => a.id)).toEqual([37, 38, 39, 40]);
  });

  it('clamps out-of-range pages to [1, totalPages] and handles empty pools', () => {
    const pool = Array.from({ length: 10 }, (_, i) => makeUpcoming(i + 1));
    expect(paginateUpcomingPool(pool, 99, 18).currentPage).toBe(1);
    expect(paginateUpcomingPool(pool, -3, 18).currentPage).toBe(1);

    const empty = paginateUpcomingPool([], 1, 18);
    expect(empty.totalPages).toBe(1);
    expect(empty.totalItems).toBe(0);
    expect(empty.hasNextPage).toBe(false);
    expect(empty.items).toHaveLength(0);
  });
});
