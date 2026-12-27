import { getAnimeByIds, getAnimeDetail } from '@/lib/anilist/client';
import type { Anime } from '@/lib/anilist/types';

export interface AnimeSnapshot {
  mal_id?: number | null;
  title: string | null;
  image_url: string | null;
  format: string | null;
  episodes_total: number | null;
  duration_minutes?: number | null;
  score: number | null;
  genres?: string[];
  studios?: string[];
  airing_status: string | null;
  synopsis?: string | null;
  year?: number | null;
}

export function animeToSnapshot(anime: Anime): AnimeSnapshot {
  return {
    mal_id: anime.malId ?? null,
    title: anime.title,
    image_url: anime.image || null,
    format: anime.format ?? null,
    episodes_total: anime.episodes ?? null,
    duration_minutes: anime.duration ?? null,
    score: anime.score ?? null,
    genres: anime.genres ?? [],
    studios: anime.studios ?? [],
    airing_status: anime.status ?? null,
    synopsis: anime.synopsis || null,
    year: anime.year ?? null,
  };
}

export async function fetchAnimeSnapshot(anilistId: number): Promise<AnimeSnapshot> {
  try {
    const anime = await getAnimeDetail(anilistId);
    return animeToSnapshot(anime);
  } catch {
    return {
      mal_id: null,
      title: `Anime #${anilistId}`,
      image_url: null,
      format: null,
      episodes_total: null,
      duration_minutes: null,
      score: null,
      genres: [],
      studios: [],
      airing_status: null,
      synopsis: null,
      year: null,
    };
  }
}

export async function fetchAnimeSnapshotsBatch(anilistIds: number[]): Promise<Map<number, AnimeSnapshot>> {
  const map = new Map<number, AnimeSnapshot>();
  if (anilistIds.length === 0) return map;
  try {
    const list = await getAnimeByIds(anilistIds);
    for (const anime of list) {
      map.set(anime.id, animeToSnapshot(anime));
    }
  } catch {
    // Non-fatal: callers handle missing entries gracefully
  }
  return map;
}
