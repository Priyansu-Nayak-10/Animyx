export const SUPABASE_PAGE_SIZE = 1000;

export interface PaginatedQueryResult<T> {
  data: T[] | null;
  error: { message: string } | null;
}

/**
 * Fetches all rows across Supabase's 1,000-row response cap using `.range()`.
 * Callers must apply a deterministic `.order(...)` on the query so pages
 * neither miss nor duplicate rows.
 */
export async function fetchAllSupabaseRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PaginatedQueryResult<T>>,
  pageSize = SUPABASE_PAGE_SIZE,
): Promise<{ data: T[]; error: { message: string } | null }> {
  const safeSize = Math.max(1, pageSize);
  const all: T[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await fetchPage(from, from + safeSize - 1);
    if (error) {
      return { data: [], error };
    }
    const batch = data ?? [];
    all.push(...batch);
    if (batch.length < safeSize) {
      return { data: all, error: null };
    }
    from += safeSize;
  }
}
