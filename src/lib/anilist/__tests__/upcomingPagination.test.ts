import { describe, expect, it } from 'vitest';
import {
  buildUpcomingPool,
  isFutureOrUndatedUpcoming,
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

  it('orders exact date -> month only at end of month -> later months -> year only -> Date TBA before paginating', () => {
    const tba = makeUpcoming(1, null);
    const yearOnly2026 = makeUpcoming(2, { year: 2026, month: null, day: null });
    const yearOnly2027 = makeUpcoming(6, { year: 2027, month: null, day: null });
    const monthOnlyJan = makeUpcoming(3, { year: 2027, month: 1, day: null });
    const exactJan = makeUpcoming(4, { year: 2027, month: 1, day: 12 });
    const exactApr = makeUpcoming(5, { year: 2027, month: 4, day: 3 });

    const ordered = sortUpcomingAnime([
      tba,
      yearOnly2027,
      exactApr,
      yearOnly2026,
      monthOnlyJan,
      exactJan,
    ]);
    // Exact Jan -> Month-only Jan -> Exact Apr -> Year-only 2026 -> Year-only 2027 -> TBA
    expect(ordered.map((a) => a.id)).toEqual([4, 3, 5, 2, 6, 1]);
  });

  it('filters out already-released or past-date entries from the upcoming pool', () => {
    const now = new Date('2026-12-24T12:00:00.000Z');
    const pastExact = makeUpcoming(1, { year: 2026, month: 12, day: 20 });
    const pastMonth = makeUpcoming(2, { year: 2026, month: 11, day: null });
    const pastYear = makeUpcoming(3, { year: 2025, month: null, day: null });
    const alreadyAiring = {
      ...makeUpcoming(4, { year: 2027, month: 1, day: 5 }),
      rawStatus: 'RELEASING' as const,
    };
    const futureExact = makeUpcoming(5, { year: 2026, month: 12, day: 27 });
    const futureYearOnly = makeUpcoming(6, { year: 2026, month: null, day: null });
    const tba = makeUpcoming(7, null);

    expect(isFutureOrUndatedUpcoming(pastExact, now)).toBe(false);
    expect(isFutureOrUndatedUpcoming(pastMonth, now)).toBe(false);
    expect(isFutureOrUndatedUpcoming(pastYear, now)).toBe(false);
    expect(isFutureOrUndatedUpcoming(alreadyAiring, now)).toBe(false);
    expect(isFutureOrUndatedUpcoming(futureExact, now)).toBe(true);
    expect(isFutureOrUndatedUpcoming(futureYearOnly, now)).toBe(true);
    expect(isFutureOrUndatedUpcoming(tba, now)).toBe(true);

    const { pool } = buildUpcomingPool(
      [pastExact, pastMonth, pastYear, alreadyAiring, futureExact, futureYearOnly],
      [tba],
      100,
      now,
    );
    expect(pool.map((a) => a.id)).toEqual([5, 6, 7]);
  });

  it('caps TBA entries only while preserving all dated upcoming titles and deduplicating', () => {
    const now = new Date('2026-12-24T12:00:00.000Z');
    const dated = Array.from({ length: 125 }, (_, i) =>
      makeUpcoming(i + 1, { year: 2027, month: 1, day: (i % 28) + 1 }),
    );
    const tba = Array.from({ length: 150 }, (_, i) => makeUpcoming(1000 + i, null));
    // Duplicate of dated id=1 inside tba list must not duplicate
    const dup = makeUpcoming(1, null);

    const { pool, datedCount, tbaCount } = buildUpcomingPool(dated, [dup, ...tba], 100, now);
    expect(datedCount).toBe(125);
    expect(tbaCount).toBe(100);
    expect(pool).toHaveLength(225);
    // Dated entries all appear before TBA entries
    expect(pool.slice(0, 125).every((a) => a.startDate?.year === 2027)).toBe(true);
    expect(pool.slice(125).every((a) => !a.startDate?.year)).toBe(true);
  });
});
