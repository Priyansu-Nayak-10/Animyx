import { getShufflePoolAnime, searchReleasedAnime, type DiscoverParams } from './client';
import { searchReleasedAnimeWithCorrection } from './searchTypo';
import type { Anime } from './types';

export type DiscoverPaginationMode = 'shuffle' | 'exact' | 'unknown';

export interface DiscoverQueryInput {
  q?: string;
  genres?: string;
  tags?: string;
  year?: string;
  season?: string;
  type?: string;
  status?: string;
  min_score?: string;
  order_by?: string;
  page?: number;
  seed?: string;
}

export interface DiscoverResult {
  mode: DiscoverPaginationMode;
  items: Anime[];
  currentPage: number;
  totalPages?: number;
  totalCount?: number;
  hasNextPage: boolean;
  correctedQuery?: string;
  originalQuery?: string;
}

const PAGE_SIZE = 18;
const PROBE_SIZE = 50;

const DISCOVER_KNOWN_KEYS = [
  'genres',
  'min_score',
  'order_by',
  'page',
  'q',
  'season',
  'seed',
  'status',
  'tags',
  'type',
  'year',
] as const;

export function buildDiscoverCacheKey(sp: URLSearchParams): string {
  const canonical = new URLSearchParams();
  for (const key of DISCOVER_KNOWN_KEYS) {
    if (key === 'page') {
      const page = Math.max(1, Number.parseInt(sp.get('page') || '1', 10) || 1);
      canonical.set('page', String(page));
      continue;
    }
    const raw = sp.get(key);
    const val = key === 'q' ? raw?.trim() : raw;
    if (val) {
      canonical.set(key, val);
    }
  }
  return `discover:${canonical.toString()}`;
}

export function isDefaultShuffleView(input: DiscoverQueryInput): boolean {
  return Boolean(
    !input.q?.trim() &&
      !input.genres?.trim() &&
      !input.tags?.trim() &&
      !input.year?.trim() &&
      !input.season?.trim() &&
      !input.type?.trim() &&
      !input.status?.trim() &&
      !input.min_score?.trim() &&
      (!input.order_by || input.order_by === 'shuffle'),
  );
}

export async function discoverAnime(input: DiscoverQueryInput): Promise<DiscoverResult> {
  if (isDefaultShuffleView(input)) {
    const res = await getShufflePoolAnime({}, input.seed || 'animyx', 1, PAGE_SIZE);
    return {
      mode: 'shuffle',
      items: res.data,
      currentPage: 1,
      totalPages: 1,
      totalCount: res.data.length,
      hasNextPage: false,
    };
  }

  const q = input.q?.trim() || undefined;
  const hasQuery = Boolean(q);
  const requestedPage = Math.max(
    1,
    typeof input.page === 'number' && Number.isFinite(input.page) ? Math.trunc(input.page) : 1,
  );
  const effectiveOrderBy =
    input.order_by && input.order_by !== 'shuffle'
      ? input.order_by
      : hasQuery
        ? 'relevance'
        : 'popularity';

  const baseParams: DiscoverParams = {
    q,
    genres: input.genres || undefined,
    tags: input.tags || undefined,
    year: input.year || undefined,
    season: input.season || undefined,
    type: input.type || undefined,
    status: input.status === 'upcoming' ? undefined : input.status || undefined,
    min_score: input.min_score || undefined,
    order_by: effectiveOrderBy,
    sort: effectiveOrderBy === 'title' ? 'asc' : 'desc',
  };

  const firstPage = hasQuery
    ? await searchReleasedAnimeWithCorrection(
        { ...baseParams, page: 1, limit: PROBE_SIZE },
        true,
      )
    : await searchReleasedAnime({ ...baseParams, page: 1, limit: PROBE_SIZE });

  const correctedQuery =
    'correctedQuery' in firstPage && typeof firstPage.correctedQuery === 'string'
      ? firstPage.correctedQuery
      : undefined;
  const originalQuery =
    'originalQuery' in firstPage && typeof firstPage.originalQuery === 'string'
      ? firstPage.originalQuery
      : undefined;

  // Complete result set (<= 50 items): paginate locally at 18/page with exact counts
  if (!firstPage.pagination.hasNextPage) {
    const totalCount = firstPage.data.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
    const safePage = Math.min(requestedPage, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;

    return {
      mode: 'exact',
      items: firstPage.data.slice(start, start + PAGE_SIZE),
      currentPage: safePage,
      totalPages,
      totalCount,
      hasNextPage: safePage < totalPages,
      correctedQuery,
      originalQuery,
    };
  }

  // Large result set (> 50 items): estimate totalPages from AniList pageInfo.total
  // and refine with hasNextPage so Paginator always shows 1, 2 ... lastPage.
  const rawTotal = firstPage.pagination.total;
  const estimatedTotalPages =
    rawTotal > 0 ? Math.max(2, Math.ceil(rawTotal / PAGE_SIZE)) : 0;

  if (requestedPage === 1) {
    if (estimatedTotalPages > 0) {
      return {
        mode: 'exact',
        items: firstPage.data.slice(0, PAGE_SIZE),
        currentPage: 1,
        totalPages: estimatedTotalPages,
        totalCount: rawTotal,
        hasNextPage: true,
        correctedQuery,
        originalQuery,
      };
    }
    return {
      mode: 'unknown',
      items: firstPage.data.slice(0, PAGE_SIZE),
      currentPage: 1,
      hasNextPage: true,
      correctedQuery,
      originalQuery,
    };
  }

  if (requestedPage === 2 && firstPage.data.length >= PAGE_SIZE * 2) {
    const hasMore = firstPage.data.length > PAGE_SIZE * 2 || estimatedTotalPages > 2;
    if (estimatedTotalPages > 0) {
      return {
        mode: 'exact',
        items: firstPage.data.slice(PAGE_SIZE, PAGE_SIZE * 2),
        currentPage: 2,
        totalPages: Math.max(hasMore ? 3 : 2, estimatedTotalPages),
        totalCount: rawTotal,
        hasNextPage: hasMore,
        correctedQuery,
        originalQuery,
      };
    }
    return {
      mode: 'unknown',
      items: firstPage.data.slice(PAGE_SIZE, PAGE_SIZE * 2),
      currentPage: 2,
      hasNextPage: true,
      correctedQuery,
      originalQuery,
    };
  }

  const pageRes = await searchReleasedAnime({
    ...baseParams,
    q: correctedQuery ?? baseParams.q,
    page: requestedPage,
    limit: PAGE_SIZE,
  });

  if (pageRes.data.length === 0) {
    // Out-of-range page fallback
    if (estimatedTotalPages > 0) {
      return {
        mode: 'exact',
        items: firstPage.data.slice(0, PAGE_SIZE),
        currentPage: 1,
        totalPages: estimatedTotalPages,
        totalCount: rawTotal,
        hasNextPage: true,
        correctedQuery,
        originalQuery,
      };
    }
    return {
      mode: 'unknown',
      items: firstPage.data.slice(0, PAGE_SIZE),
      currentPage: 1,
      hasNextPage: true,
      correctedQuery,
      originalQuery,
    };
  }

  const pageTotal = pageRes.pagination.total || rawTotal;
  const pageLast = pageRes.pagination.hasNextPage
    ? Math.max(
        requestedPage + 1,
        pageRes.pagination.lastPage > 1 ? pageRes.pagination.lastPage : estimatedTotalPages,
      )
    : requestedPage;

  if (pageLast > 0) {
    return {
      mode: 'exact',
      items: pageRes.data,
      currentPage: requestedPage,
      totalPages: pageLast,
      totalCount: pageTotal > 0 ? pageTotal : undefined,
      hasNextPage: pageRes.pagination.hasNextPage,
      correctedQuery,
      originalQuery,
    };
  }

  return {
    mode: 'unknown',
    items: pageRes.data,
    currentPage: requestedPage,
    hasNextPage: pageRes.pagination.hasNextPage,
    correctedQuery,
    originalQuery,
  };
}
