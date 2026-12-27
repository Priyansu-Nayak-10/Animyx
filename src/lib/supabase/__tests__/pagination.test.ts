import { describe, expect, it, vi } from 'vitest';
import { fetchAllSupabaseRows } from '../pagination';

describe('fetchAllSupabaseRows', () => {
  it('paginates across multiple pages until a partial page is returned', async () => {
    const allRows = Array.from({ length: 7 }, (_, i) => ({ id: i + 1 }));
    const fetchPage = vi.fn(async (from: number, to: number) => ({
      data: allRows.slice(from, to + 1),
      error: null,
    }));

    const res = await fetchAllSupabaseRows(fetchPage, 3);
    expect(res.error).toBeNull();
    expect(res.data).toEqual(allRows);
    expect(fetchPage).toHaveBeenCalledTimes(3);
    expect(fetchPage).toHaveBeenNthCalledWith(1, 0, 2);
    expect(fetchPage).toHaveBeenNthCalledWith(2, 3, 5);
    expect(fetchPage).toHaveBeenNthCalledWith(3, 6, 8);
  });

  it('stops and returns error if any page fails', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce({ data: [{ id: 1 }, { id: 2 }], error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'DB timeout' } });

    const res = await fetchAllSupabaseRows(fetchPage, 2);
    expect(res.data).toEqual([]);
    expect(res.error).toEqual({ message: 'DB timeout' });
  });
});
