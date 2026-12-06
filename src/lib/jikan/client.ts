import type {
  JikanAnime,
  JikanCharacterItem,
  JikanGenre,
  JikanPagination,
  JikanRecommendationItem,
} from './types';

const JIKAN_BASE = 'https://api.jikan.moe/v4';

export const REVALIDATE = {
  TRENDING_SEASON: 3600, // 1h
  DETAIL: 86400, // 24h
  SEARCH: 300, // 5m
} as const;

// Simple serialized queue enforcing >= 350ms spacing (~2.8 req/s, respecting Jikan's 3 req/s limit)
let queueTail: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = queueTail.then(async () => {
    const waitMs = Math.max(0, 360 - (Date.now() - lastRequestAt));
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs));
    }
    lastRequestAt = Date.now();
    return fn();
  });
  queueTail = next.catch(() => undefined);
  return next;
}

async function jikanFetch<T>(path: string, revalidateSeconds: number, retries = 3): Promise<T> {
  return enqueue(async () => {
    let attempt = 0;
    while (true) {
      const res = await fetch(`${JIKAN_BASE}${path}`, {
        headers: { Accept: 'application/json' },
        next: { revalidate: revalidateSeconds },
      });

      if (res.ok) {
        return (await res.json()) as T;
      }

      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        attempt += 1;
        const backoffMs = 500 * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, backoffMs));
        continue;
      }

      throw new Error(`Jikan request failed (${res.status}) for ${path}`);
    }
  });
}

export async function getMostHypedHero(limit = 5): Promise<JikanAnime[]> {
  const [upcoming, top] = await Promise.allSettled([
    jikanFetch<{ data: JikanAnime[] }>(`/seasons/upcoming?limit=12&sfw=true`, REVALIDATE.TRENDING_SEASON),
    jikanFetch<{ data: JikanAnime[] }>(`/top/anime?filter=bypopularity&limit=10&sfw=true`, REVALIDATE.TRENDING_SEASON),
  ]);

  const seen = new Set<number>();
  const combined: JikanAnime[] = [];

  const upList = upcoming.status === 'fulfilled' ? upcoming.value.data : [];
  const topList = top.status === 'fulfilled' ? top.value.data : [];

  for (const item of [...upList, ...topList]) {
    if (!seen.has(item.mal_id)) {
      seen.add(item.mal_id);
      combined.push(item);
    }
    if (combined.length >= limit) break;
  }

  return combined;
}

export async function getTrendingAnime(limit = 12): Promise<JikanAnime[]> {
  const res = await jikanFetch<{ data: JikanAnime[] }>(
    `/top/anime?filter=airing&limit=${limit}&sfw=true`,
    REVALIDATE.TRENDING_SEASON,
  );
  return res.data ?? [];
}

export async function getSeasonNowAnime(limit = 12): Promise<JikanAnime[]> {
  const res = await jikanFetch<{ data: JikanAnime[] }>(
    `/seasons/now?limit=${limit}&sfw=true`,
    REVALIDATE.TRENDING_SEASON,
  );
  return res.data ?? [];
}

export interface DiscoverParams {
  q?: string;
  genres?: string;
  year?: string;
  season?: string;
  type?: string;
  status?: string;
  min_score?: string;
  order_by?: string;
  sort?: string;
  page?: number;
  limit?: number;
}

export async function searchAnime(
  params: DiscoverParams,
): Promise<{ data: JikanAnime[]; pagination: JikanPagination }> {
  // If year + season are provided without query/other filters, Jikan has a dedicated season endpoint
  const hasOnlySeason =
    Boolean(params.year && params.season) &&
    !params.q &&
    !params.genres &&
    !params.type &&
    !params.status &&
    !params.min_score;

  if (hasOnlySeason) {
    const res = await jikanFetch<{ data: JikanAnime[]; pagination: JikanPagination }>(
      `/seasons/${encodeURIComponent(params.year!)}/${encodeURIComponent(params.season!.toLowerCase())}?page=${params.page ?? 1}&sfw=true`,
      REVALIDATE.TRENDING_SEASON,
    );
    return {
      data: res.data ?? [],
      pagination: res.pagination ?? { last_visible_page: 1, has_next_page: false, current_page: 1 },
    };
  }

  const qs = new URLSearchParams({
    sfw: 'true',
    page: String(params.page ?? 1),
    limit: String(params.limit ?? 24),
  });

  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.genres) qs.set('genres', params.genres);
  if (params.type) qs.set('type', params.type);
  if (params.status) qs.set('status', params.status);
  if (params.min_score) qs.set('min_score', params.min_score);
  if (params.order_by) qs.set('order_by', params.order_by);
  if (params.sort) qs.set('sort', params.sort);
  if (params.year) qs.set('start_date', `${params.year}-01-01`);

  const res = await jikanFetch<{ data: JikanAnime[]; pagination: JikanPagination }>(
    `/anime?${qs.toString()}`,
    REVALIDATE.SEARCH,
  );
  return {
    data: res.data ?? [],
    pagination: res.pagination ?? { last_visible_page: 1, has_next_page: false, current_page: 1 },
  };
}

export async function getAnimeGenres(): Promise<JikanGenre[]> {
  const res = await jikanFetch<{ data: JikanGenre[] }>(`/genres/anime`, REVALIDATE.DETAIL);
  return res.data ?? [];
}

export async function getAnimeDetailBundle(malId: number): Promise<{
  anime: JikanAnime;
  streaming: Array<{ name: string; url: string }>;
  characters: JikanCharacterItem[];
  recommendations: JikanRecommendationItem[];
}> {
  const detailRes = await jikanFetch<{ data: JikanAnime }>(`/anime/${malId}/full`, REVALIDATE.DETAIL);

  const [streamingRes, charsRes, recsRes] = await Promise.allSettled([
    jikanFetch<{ data: Array<{ name: string; url: string }> }>(`/anime/${malId}/streaming`, REVALIDATE.DETAIL),
    jikanFetch<{ data: JikanCharacterItem[] }>(`/anime/${malId}/characters`, REVALIDATE.DETAIL),
    jikanFetch<{ data: JikanRecommendationItem[] }>(`/anime/${malId}/recommendations`, REVALIDATE.DETAIL),
  ]);

  return {
    anime: detailRes.data,
    streaming:
      streamingRes.status === 'fulfilled'
        ? streamingRes.value.data ?? []
        : detailRes.data.streaming ?? [],
    characters: charsRes.status === 'fulfilled' ? (charsRes.value.data ?? []).slice(0, 12) : [],
    recommendations: recsRes.status === 'fulfilled' ? (recsRes.value.data ?? []).slice(0, 10) : [],
  };
}

export type ScheduleDay =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export async function getWeeklySchedule(day: ScheduleDay): Promise<JikanAnime[]> {
  const res = await jikanFetch<{ data: JikanAnime[] }>(
    `/schedules?filter=${encodeURIComponent(day)}&sfw=true`,
    REVALIDATE.TRENDING_SEASON,
  );
  return res.data ?? [];
}

export async function getAnimeWatchSnapshot(malId: number): Promise<{
  anime: JikanAnime;
  relations: NonNullable<JikanAnime['relations']>;
}> {
  const detail = await jikanFetch<{ data: JikanAnime }>(`/anime/${malId}`, REVALIDATE.SEARCH);
  const rel = await jikanFetch<{ data: NonNullable<JikanAnime['relations']> }>(
    `/anime/${malId}/relations`,
    REVALIDATE.SEARCH,
  );
  return {
    anime: detail.data,
    relations: rel.data ?? [],
  };
}
