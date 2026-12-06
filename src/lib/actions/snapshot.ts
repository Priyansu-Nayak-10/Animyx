import { getAnimeDetailBundle } from '@/lib/jikan/client';
import { getAnimeTitle, getPosterUrl } from '@/lib/utils';

export interface AnimeSnapshot {
  title: string | null;
  image_url: string | null;
  type: string | null;
  episodes_total: number | null;
  score: number | null;
  airing_status: string | null;
}

export async function fetchAnimeSnapshot(malId: number): Promise<AnimeSnapshot> {
  try {
    const { anime } = await getAnimeDetailBundle(malId);
    return {
      title: getAnimeTitle(anime),
      image_url: getPosterUrl(anime) || null,
      type: anime.type ?? null,
      episodes_total: anime.episodes ?? null,
      score: anime.score ?? null,
      airing_status: anime.status ?? null,
    };
  } catch {
    return {
      title: `Anime #${malId}`,
      image_url: null,
      type: null,
      episodes_total: null,
      score: null,
      airing_status: null,
    };
  }
}
