import { unstable_cache } from 'next/cache';
import type { Anime, AnimeStatus } from './types';
import type { PopularIndexEntry } from './searchRank';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

function mapStatus(raw: string | null | undefined): AnimeStatus {
  switch (raw) {
    case 'NOT_YET_RELEASED':
      return 'Not yet aired';
    case 'RELEASING':
      return 'Airing';
    case 'FINISHED':
      return 'Finished';
    case 'CANCELLED':
      return 'Cancelled';
    case 'HIATUS':
      return 'Hiatus';
    default:
      return 'Finished';
  }
}

async function fetchPopularAnimePage(page: number): Promise<PopularIndexEntry[]> {
  const query = `
    query PopularSuggestIndex($page: Int) {
      Page(page: $page, perPage: 50) {
        media(type: ANIME, isAdult: false, status_not: NOT_YET_RELEASED, sort: POPULARITY_DESC) {
          id
          idMal
          title {
            english
            romaji
          }
          synonyms
          coverImage {
            extraLarge
            large
          }
          averageScore
          format
          episodes
          duration
          status
          season
          seasonYear
          genres
        }
      }
    }
  `;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { page } }),
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: {
        Page?: {
          media?: Array<{
            id: number;
            idMal?: number | null;
            title?: { english?: string | null; romaji?: string | null } | null;
            synonyms?: string[] | null;
            coverImage?: { extraLarge?: string | null; large?: string | null } | null;
            averageScore?: number | null;
            format?: string | null;
            episodes?: number | null;
            duration?: number | null;
            status?: string | null;
            season?: string | null;
            seasonYear?: number | null;
            genres?: string[] | null;
          }>;
        };
      };
    };

    return (json.data?.Page?.media ?? []).map((m) => {
      const english = m.title?.english?.trim() || '';
      const romaji = m.title?.romaji?.trim() || '';
      const title = english || romaji || `Anime #${m.id}`;
      const anime: Anime = {
        id: m.id,
        malId: m.idMal ?? null,
        title,
        titleRomaji: romaji || title,
        image: m.coverImage?.large || m.coverImage?.extraLarge || '',
        banner: null,
        synopsis: '',
        score: typeof m.averageScore === 'number' ? m.averageScore / 10 : null,
        format: m.format ?? null,
        episodes: m.episodes ?? null,
        duration: m.duration ?? null,
        status: mapStatus(m.status),
        rawStatus: (m.status as Anime['rawStatus']) ?? null,
        season: m.season ?? null,
        year: m.seasonYear ?? null,
        genres: m.genres ?? [],
        studios: [],
        nextEpisode: null,
      };
      const searchNames = [
        english,
        romaji,
        ...(m.synonyms ?? []).filter((s) => Boolean(s && /^[a-zA-Z0-9\s:.'\-!?&]+$/.test(s))),
      ].filter(Boolean);
      return { anime, searchNames };
    });
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export const getCachedPopularAnimeIndex = unstable_cache(
  async (): Promise<PopularIndexEntry[]> => {
    const pages = await Promise.all([1, 2, 3].map((p) => fetchPopularAnimePage(p)));
    return pages.flat();
  },
  ['anilist-popular-suggest-index-v2'],
  { revalidate: 86400 },
);
