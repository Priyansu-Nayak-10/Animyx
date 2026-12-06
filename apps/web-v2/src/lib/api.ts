import type { AniListCalendarEntry, JikanAnime } from '../types/anime';

const JIKAN = 'https://api.jikan.moe/v4';
const ANILIST = 'https://graphql.anilist.co';

const CALENDAR_QUERY = `
query ($airingAtGreater: Int, $airingAtLesser: Int) {
  Page(page: 1, perPage: 50) {
    airingSchedules(airingAt_greater: $airingAtGreater, airingAt_lesser: $airingAtLesser, sort: TIME) {
      episode
      airingAt
      media {
        id
        idMal
        episodes
        status
        title { english romaji }
        coverImage { large medium }
        genres
      }
    }
  }
}
`;

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

async function fetchWithDevFallback<T>(apiPath: string, devFallback: () => Promise<T>): Promise<T> {
  try {
    return await fetchJson<T>(apiPath);
  } catch (err) {
    if (import.meta.env.DEV) {
      return devFallback();
    }
    throw err;
  }
}

export function getAnimeTitle(
  anime: Pick<JikanAnime, 'title' | 'title_english' | 'title_japanese'>,
  lang: 'english' | 'romaji' | 'japanese' = 'english',
): string {
  if (lang === 'japanese') return anime.title_japanese || anime.title;
  if (lang === 'romaji') return anime.title;
  return anime.title_english || anime.title;
}

export function getAnimePoster(anime: Pick<JikanAnime, 'images'>, dataSaver = false): string {
  const webp = anime.images?.webp;
  const jpg = anime.images?.jpg;
  if (dataSaver) {
    return webp?.small_image_url || jpg?.small_image_url || webp?.image_url || jpg?.image_url || '';
  }
  return webp?.large_image_url || jpg?.large_image_url || webp?.image_url || jpg?.image_url || '';
}

export const animeApi = {
  getAiring: (limit = 16) =>
    fetchWithDevFallback<{ data: JikanAnime[] }>(
      `/api/anime/airing?limit=${limit}`,
      () => fetchJson(`${JIKAN}/seasons/now?limit=${limit}&sfw=true`),
    ),

  getTop: (page = 1, limit = 24) =>
    fetchWithDevFallback<{ data: JikanAnime[] }>(
      `/api/anime/top?page=${page}&limit=${limit}`,
      () => fetchJson(`${JIKAN}/top/anime?page=${page}&limit=${limit}&sfw=true`),
    ),

  getUpcoming: (page = 1, limit = 16) =>
    fetchWithDevFallback<{ data: JikanAnime[] }>(
      `/api/anime/upcoming?page=${page}&limit=${limit}`,
      () => fetchJson(`${JIKAN}/seasons/upcoming?page=${page}&limit=${limit}&sfw=true`),
    ),

  getSeasonal: (year: number, season: string, page = 1) =>
    fetchWithDevFallback<{ data: JikanAnime[]; pagination?: { has_next_page?: boolean; last_visible_page?: number } }>(
      `/api/anime/season/${year}/${season}?page=${page}`,
      () => fetchJson(`${JIKAN}/seasons/${year}/${season}?page=${page}&sfw=true`),
    ),

  search: (params: Record<string, string>) => {
    const qs = new URLSearchParams(params);
    const jikanQs = new URLSearchParams({ sfw: 'true', ...params });
    return fetchWithDevFallback<{
      data: JikanAnime[];
      pagination?: { has_next_page?: boolean; last_visible_page?: number; items?: { total?: number } };
    }>(`/api/anime/search?${qs.toString()}`, () => fetchJson(`${JIKAN}/anime?${jikanQs.toString()}`));
  },

  getCalendar: () =>
    fetchWithDevFallback<{ data: AniListCalendarEntry[] }>('/api/anime/calendar', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const res = await fetchJson<{ data?: { Page?: { airingSchedules?: AniListCalendarEntry[] } } }>(ANILIST, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: CALENDAR_QUERY,
          variables: { airingAtGreater: nowSec - 6 * 3600, airingAtLesser: nowSec + 7 * 24 * 3600 },
        }),
      });
      return { data: res.data?.Page?.airingSchedules ?? [] };
    }),

  getDetail: (malId: number) =>
    fetchWithDevFallback<{ data: JikanAnime }>(`/api/anime/${malId}`, async () => {
      const [detail, rel] = await Promise.allSettled([
        fetchJson<{ data: JikanAnime }>(`${JIKAN}/anime/${malId}/full`),
        fetchJson<{ data: JikanAnime['relations'] }>(`${JIKAN}/anime/${malId}/relations`),
      ]);
      if (detail.status !== 'fulfilled') throw new Error('Anime not found');
      return {
        data: {
          ...detail.value.data,
          relations: rel.status === 'fulfilled' ? rel.value.data ?? [] : [],
        },
      };
    }),
};
