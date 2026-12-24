import { describe, expect, it } from 'vitest';
import {
  buildUpcomingPool,
  paginateUpcomingPool,
  sortUpcomingAnime,
} from '@/lib/anilist/client';
import type { Anime, FuzzyDate } from '@/lib/anilist/types';

function makeUpcoming(
  id: number,
  startDate: FuzzyDate | null = { year: 2027, month: 1, day: 1 },
): Anime {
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
    year: startDate?.year ?? null,
    studios: [],
    startDate,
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

  it('orders exact date -> month only -> year only -> Date TBA before paginating', () => {
    const tba = makeUpcoming(1, null);
    const yearOnly = makeUpcoming(2, { year: 2027, month: null, day: null });
    const monthOnly = makeUpcoming(3, { year: 2027, month: 1, day: null });
    const exactJan = makeUpcoming(4, { year: 2027, month: 1, day: 12 });
    const exactApr = makeUpcoming(5, { year: 2027, month: 4, day: 3 });

    const ordered = sortUpcomingAnime([tba, yearOnly, exactApr, monthOnly, exactJan]);
    expect(ordered.map((a) => a.id)).toEqual([4, 3, 5, 2, 1]);
  });

  it('caps TBA entries only while preserving all dated upcoming titles and deduplicating', () => {
    const dated = Array.from({ length: 125 }, (_, i) =>
      makeUpcoming(i + 1, { year: 2027, month: 1, day: (i % 28) + 1 }),
    );
    const tba = Array.from({ length: 150 }, (_, i) => makeUpcoming(1000 + i, null));
    // Duplicate of dated id=1 inside tba list must not duplicate
    const dup = makeUpcoming(1, null);

    const { pool, datedCount, tbaCount } = buildUpcomingPool(dated, [dup, ...tba], 100);
    expect(datedCount).toBe(125);
    expect(tbaCount).toBe(100);
    expect(pool).toHaveLength(225);
    // Dated entries all appear before TBA entries
    expect(pool.slice(0, 125).every((a) => a.startDate?.year === 2027)).toBe(true);
    expect(pool.slice(125).every((a) => !a.startDate?.year)).toBe(true);
  });
});
