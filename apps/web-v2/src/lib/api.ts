import type { AniListCalendarEntry, JikanAnime } from '../types/anime';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export function getAnimeTitle(anime: Pick<JikanAnime, 'title' | 'title_english' | 'title_japanese'>, lang: 'english' | 'romaji' | 'japanese' = 'english'): string {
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
  getAiring: (limit = 16) => fetchJson<{ data: JikanAnime[] }>(`/api/anime/airing?limit=${limit}`),
  getTop: (page = 1, limit = 24) => fetchJson<{ data: JikanAnime[] }>(`/api/anime/top?page=${page}&limit=${limit}`),
  getUpcoming: (page = 1, limit = 16) => fetchJson<{ data: JikanAnime[] }>(`/api/anime/upcoming?page=${page}&limit=${limit}`),
  getSeasonal: (year: number, season: string, page = 1) =>
    fetchJson<{ data: JikanAnime[]; pagination?: { has_next_page?: boolean; last_visible_page?: number } }>(
      `/api/anime/season/${year}/${season}?page=${page}`,
    ),
  search: (params: Record<string, string>) => {
    const qs = new URLSearchParams(params);
    return fetchJson<{ data: JikanAnime[]; pagination?: { has_next_page?: boolean; last_visible_page?: number; items?: { total?: number } } }>(
      `/api/anime/search?${qs.toString()}`,
    );
  },
  getCalendar: () => fetchJson<{ data: AniListCalendarEntry[] }>('/api/anime/calendar'),
  getDetail: (malId: number) => fetchJson<{ data: JikanAnime }>(`/api/anime/${malId}`),
};
