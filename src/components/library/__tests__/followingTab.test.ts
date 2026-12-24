import { describe, expect, it } from 'vitest';
import {
  FOLLOWING_PAGE_SIZE,
  sortAndPaginateFollows,
} from '@/components/library/FollowingGrid';
import type { ReleaseFollowEntry } from '@/components/providers/LibraryProvider';

function makeFollow(
  id: number,
  startDate: string | null = null,
  createdAt = '2026-12-01T00:00:00.000Z',
): ReleaseFollowEntry {
  return {
    anilist_id: id,
    title: `Followed #${id}`,
    image_url: null,
    format: 'TV',
    episodes_total: 12,
    airing_status: 'Not yet aired',
    start_date: startDate,
    created_at: createdAt,
  };
}

describe('FollowingGrid sortAndPaginateFollows', () => {
  it('orders dated follows earliest-first and places TBA entries after dated ones', () => {
    const items = [
      makeFollow(1, null, '2026-12-10T00:00:00.000Z'),
      makeFollow(2, '2027-04-01'),
      makeFollow(3, '2027-01-15'),
      makeFollow(4, null, '2026-12-20T00:00:00.000Z'),
    ];

    const res = sortAndPaginateFollows(items, 1, 18);
    expect(res.visible.map((x) => x.anilist_id)).toEqual([3, 2, 4, 1]);
    expect(res.totalItems).toBe(4);
    expect(res.totalPages).toBe(1);
  });

  it('paginates with FOLLOWING_PAGE_SIZE and clamps out-of-range pages', () => {
    const items = Array.from({ length: FOLLOWING_PAGE_SIZE + 5 }, (_, i) =>
      makeFollow(i + 1, `2027-01-${String((i % 28) + 1).padStart(2, '0')}`),
    );

    const p1 = sortAndPaginateFollows(items, 1);
    expect(p1.totalPages).toBe(2);
    expect(p1.visible).toHaveLength(FOLLOWING_PAGE_SIZE);

    const p2 = sortAndPaginateFollows(items, 2);
    expect(p2.currentPage).toBe(2);
    expect(p2.visible).toHaveLength(5);

    const clamped = sortAndPaginateFollows(items, 99);
    expect(clamped.currentPage).toBe(2);
  });
});
