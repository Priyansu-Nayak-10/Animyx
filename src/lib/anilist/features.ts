import { anilistQuery } from './client';
import { readCachedEntityWorks } from './entityWorksCache';
import { readPersistentCache, writePersistentCache } from './persistentCache';
import {
  mergeEntityWorks,
  type RawEntityMediaNode,
  type StudioOrCreatorItem,
} from './studios';

export type { StudioOrCreatorItem } from './studios';

export interface CharacterBirthdayItem {
  id: number;
  name: string;
  image: string | null;
  favourites: number;
  month: number;
  day: number;
  mediaId: number | null;
  mediaTitle: string | null;
}

export interface AnimeUpdateItem {
  id: string;
  animeId: number;
  title: string;
  image: string | null;
  type: 'new' | 'date' | 'delay' | 'trailer';
  headline: string;
  sourceLabel: string;
  updatedAt: number;
  format?: string | null;
  trailer?: { id: string; site?: string | null } | null;
}

export interface TopRatedEpisodeItem {
  animeId: number;
  title: string;
  episode: number;
  ratingOutOf5: number;
}

interface RawMediaNode {
  id: number;
  isAdult?: boolean | null;
  title?: { english?: string | null; romaji?: string | null } | null;
  coverImage?: { extraLarge?: string | null; large?: string | null } | null;
  format?: string | null;
  episodes?: number | null;
  duration?: number | null;
  status?: string | null;
  season?: string | null;
  seasonYear?: number | null;
  startDate?: { year?: number | null; month?: number | null; day?: number | null } | null;
  averageScore?: number | null;
  genres?: string[] | null;
  updatedAt?: number | null;
  trailer?: { id?: string | null; site?: string | null } | null;
  nextAiringEpisode?: { episode?: number | null; airingAt?: number | null } | null;
}

export async function getCharacterBirthdays(): Promise<CharacterBirthdayItem[]> {
  const query = `
    query CharacterBirthdays {
      today: Page(page: 1, perPage: 25) {
        characters(isBirthday: true, sort: FAVOURITES_DESC) {
          id
          name { full }
          image { medium large }
          favourites
          dateOfBirth { month day }
          media(perPage: 1, sort: POPULARITY_DESC, type: ANIME) {
            nodes {
              id
              isAdult
              title { english romaji }
            }
          }
        }
      }
      p1: Page(page: 1, perPage: 50) {
        characters(sort: FAVOURITES_DESC) {
          id
          name { full }
          image { medium large }
          favourites
          dateOfBirth { month day }
          media(perPage: 1, sort: POPULARITY_DESC, type: ANIME) {
            nodes {
              id
              isAdult
              title { english romaji }
            }
          }
        }
      }
      p2: Page(page: 2, perPage: 50) {
        characters(sort: FAVOURITES_DESC) {
          id
          name { full }
          image { medium large }
          favourites
          dateOfBirth { month day }
          media(perPage: 1, sort: POPULARITY_DESC, type: ANIME) {
            nodes {
              id
              isAdult
              title { english romaji }
            }
          }
        }
      }
      p3: Page(page: 3, perPage: 50) {
        characters(sort: FAVOURITES_DESC) {
          id
          name { full }
          image { medium large }
          favourites
          dateOfBirth { month day }
          media(perPage: 1, sort: POPULARITY_DESC, type: ANIME) {
            nodes {
              id
              isAdult
              title { english romaji }
            }
          }
        }
      }
    }
  `;

  type RawChar = {
    id: number;
    name?: { full?: string | null } | null;
    image?: { medium?: string | null; large?: string | null } | null;
    favourites?: number | null;
    dateOfBirth?: { month?: number | null; day?: number | null } | null;
    media?: {
      nodes?: Array<{
        id: number;
        isAdult?: boolean | null;
        title?: { english?: string | null; romaji?: string | null } | null;
      }> | null;
    } | null;
  };

  const data = await anilistQuery<{
    today?: { characters?: RawChar[] };
    p1?: { characters?: RawChar[] };
    p2?: { characters?: RawChar[] };
    p3?: { characters?: RawChar[] };
  }>('CharacterBirthdays', query, {}, 43200);

  const combined = [
    ...(data.today?.characters ?? []),
    ...(data.p1?.characters ?? []),
    ...(data.p2?.characters ?? []),
    ...(data.p3?.characters ?? []),
  ];

  const seen = new Set<number>();
  const items: CharacterBirthdayItem[] = [];

  for (const c of combined) {
    if (seen.has(c.id)) continue;
    const month = c.dateOfBirth?.month;
    const day = c.dateOfBirth?.day;
    if (!month || !day) continue;
    const primaryMedia = c.media?.nodes?.[0];
    if (primaryMedia?.isAdult) continue;

    seen.add(c.id);
    items.push({
      id: c.id,
      name: c.name?.full || 'Unknown character',
      image: c.image?.large || c.image?.medium || null,
      favourites: c.favourites ?? 0,
      month,
      day,
      mediaId: primaryMedia?.id ?? null,
      mediaTitle: primaryMedia?.title?.english || primaryMedia?.title?.romaji || null,
    });
  }

  return items;
}

export async function getStudiosAndCreators(opts?: {
  bypassCache?: boolean;
}): Promise<{
  studios: StudioOrCreatorItem[];
  creators: StudioOrCreatorItem[];
}> {
  const query = `
    query StudiosAndCreators {
      studiosPage: Page(page: 1, perPage: 20) {
        studios(sort: FAVOURITES_DESC) {
          id
          name
          favourites
          isAnimationStudio
          media(sort: POPULARITY_DESC, perPage: 12, isMain: true) {
            nodes {
              id
              isAdult
              title { english romaji }
              coverImage { large }
              format
              episodes
              duration
              status
              season
              seasonYear
              startDate { year month day }
              averageScore
              popularity
              genres
              description(asHtml: false)
            }
          }
        }
      }
      staffPage1: Page(page: 1, perPage: 50) {
        staff(sort: FAVOURITES_DESC) {
          id
          name { full native }
          image { large }
          primaryOccupations
          favourites
        }
      }
      staffPage2: Page(page: 2, perPage: 50) {
        staff(sort: FAVOURITES_DESC) {
          id
          name { full native }
          image { large }
          primaryOccupations
          favourites
        }
      }
    }
  `;

  type RawStaffItem = {
    id: number;
    name?: { full?: string | null; native?: string | null } | null;
    image?: { large?: string | null } | null;
    primaryOccupations?: string[] | null;
    favourites?: number | null;
  };

  const data = await anilistQuery<{
    studiosPage?: {
      studios?: Array<{
        id: number;
        name: string;
        favourites?: number | null;
        isAnimationStudio?: boolean | null;
        media?: { nodes?: RawEntityMediaNode[] | null } | null;
      }>;
    };
    staffPage1?: { staff?: RawStaffItem[] };
    staffPage2?: { staff?: RawStaffItem[] };
  }>('StudiosAndCreators', query, {}, 21600, {
    bypassCache: opts?.bypassCache,
    tags: ['studios-and-creators'],
  });

  const studios: StudioOrCreatorItem[] = (data.studiosPage?.studios ?? [])
    .filter((s) => s.isAnimationStudio !== false)
    .slice(0, 16)
    .map((s) => {
      const works = mergeEntityWorks(
        (s.media?.nodes ?? []).map((media) => ({ media })),
      );
      return {
        id: s.id,
        name: s.name,
        favourites: s.favourites ?? 0,
        subtitle: 'Animation studio',
        occupations: ['Animation Studio'],
        works,
      };
    })
    .filter((s) => s.works.length > 0);

  const seenStaff = new Set<number>();
  const rawStaff = [
    ...(data.staffPage1?.staff ?? []),
    ...(data.staffPage2?.staff ?? []),
  ];

  const creators: StudioOrCreatorItem[] = [];
  for (const c of rawStaff) {
    if (!c?.id || seenStaff.has(c.id)) continue;
    seenStaff.add(c.id);
    const occupations = (c.primaryOccupations ?? []).filter(Boolean);
    creators.push({
      id: c.id,
      name: c.name?.full || 'Unknown creator',
      nativeName: c.name?.native ?? null,
      image: c.image?.large ?? null,
      favourites: c.favourites ?? 0,
      subtitle: occupations[0] || 'Anime creator',
      occupations,
      works: [],
    });
  }

  // Read Supabase cache for top 8 studios & top 8 creators without blocking SSR on AniList
  const PREWARM_COUNT = 8;
  const cachedStudios = studios.slice(0, PREWARM_COUNT);
  const cachedCreators = creators.slice(0, PREWARM_COUNT);

  const [studioCacheRes, creatorCacheRes] = await Promise.all([
    Promise.allSettled(cachedStudios.map((s) => readCachedEntityWorks('studios', s.id))),
    Promise.allSettled(cachedCreators.map((c) => readCachedEntityWorks('creators', c.id))),
  ]);

  cachedStudios.forEach((studio, i) => {
    const res = studioCacheRes[i];
    if (res?.status === 'fulfilled' && res.value) {
      studio.works = res.value.works;
      studio.isFinished = res.value.isFinished;
      studio.isCompleteList = res.value.isCompleteList;
      studio.totalWorks = res.value.totalWorks;
      studio.isStale = res.value.isStale;
      studio.hasMoreToLoad = res.value.hasMoreToLoad;
    }
  });

  cachedCreators.forEach((creator, i) => {
    const res = creatorCacheRes[i];
    if (res?.status === 'fulfilled' && res.value) {
      creator.works = res.value.works;
      creator.isFinished = res.value.isFinished;
      creator.isCompleteList = res.value.isCompleteList;
      creator.totalWorks = res.value.totalWorks;
      creator.isStale = res.value.isStale;
      creator.hasMoreToLoad = res.value.hasMoreToLoad;
    }
  });

  return { studios, creators };
}

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export async function getAnimeUpdates(): Promise<{
  updates: AnimeUpdateItem[];
  topEpisodes: TopRatedEpisodeItem[];
}> {
  const query = `
    query AnimeUpdates {
      recent: Page(page: 1, perPage: 30) {
        media(type: ANIME, isAdult: false, status_in: [RELEASING, NOT_YET_RELEASED], sort: UPDATED_AT_DESC) {
          id
          title { english romaji }
          coverImage { large }
          status
          format
          startDate { year month day }
          updatedAt
          trailer { id site }
          nextAiringEpisode { episode airingAt }
        }
      }
      topAiring: Page(page: 1, perPage: 5) {
        media(type: ANIME, isAdult: false, status: RELEASING, sort: SCORE_DESC) {
          id
          title { english romaji }
          averageScore
          nextAiringEpisode { episode airingAt }
        }
      }
    }
  `;

  const data = await anilistQuery<{
    recent?: { media?: RawMediaNode[] };
    topAiring?: { media?: RawMediaNode[] };
  }>('AnimeUpdates', query, {}, 300, { timeoutMs: 20000, retries: 2 });

  const updates: AnimeUpdateItem[] = (data.recent?.media ?? []).map((m) => {
    const title = m.title?.english || m.title?.romaji || `Anime #${m.id}`;
    const updatedAt = m.updatedAt ?? Math.floor(Date.now() / 1000);

    let type: AnimeUpdateItem['type'] = 'new';
    let headline = `${m.format || 'Anime'} entry updated`;

    if (m.trailer?.id) {
      type = 'trailer';
      headline = 'New trailer available';
    } else if (m.status === 'NOT_YET_RELEASED' && m.startDate?.year) {
      type = 'date';
      const monthLabel = m.startDate.month ? MONTHS_SHORT[m.startDate.month - 1] : '';
      headline = monthLabel
        ? `Release date listed: ${monthLabel} ${m.startDate.year}`
        : `Release window listed: ${m.startDate.year}`;
    } else if (m.nextAiringEpisode?.episode) {
      type = m.nextAiringEpisode.episode === 1 ? 'new' : 'date';
      headline =
        m.nextAiringEpisode.episode === 1
          ? 'Premiere schedule listed'
          : `Episode ${m.nextAiringEpisode.episode} schedule updated`;
    } else if (m.status === 'NOT_YET_RELEASED') {
      type = 'new';
      headline = 'Upcoming release listed';
    }

    return {
      id: `${m.id}-${updatedAt}`,
      animeId: m.id,
      title,
      image: m.coverImage?.large || m.coverImage?.extraLarge || null,
      type,
      headline,
      sourceLabel: 'listed on AniList',
      updatedAt,
      format: m.format ?? null,
      trailer: m.trailer?.id ? { id: m.trailer.id, site: m.trailer.site ?? null } : null,
    };
  });

  const topEpisodes: TopRatedEpisodeItem[] = (data.topAiring?.media ?? [])
    .filter((m) => typeof m.averageScore === 'number' && m.averageScore > 0)
    .map((m) => {
      const title = m.title?.english || m.title?.romaji || `Anime #${m.id}`;
      const nextEp = m.nextAiringEpisode?.episode ?? 2;
      const airedEp = Math.max(1, nextEp - 1);
      const ratingOutOf5 = Number(((m.averageScore ?? 0) / 20).toFixed(1));
      return {
        animeId: m.id,
        title,
        episode: airedEp,
        ratingOutOf5,
      };
    });

  return { updates, topEpisodes };
}

export async function getAnimeUpdatesWithFallback(): Promise<{
  data: { updates: AnimeUpdateItem[]; topEpisodes: TopRatedEpisodeItem[] } | null;
  fromCache: boolean;
  updatedAt: string | null;
}> {
  const cacheKey = 'latest_updates';
  try {
    const data = await getAnimeUpdates();
    if (data.updates.length > 0) {
      void writePersistentCache('anime_updates_cache', cacheKey, data);
    }
    return { data, fromCache: false, updatedAt: null };
  } catch {
    const saved = await readPersistentCache<{
      updates: AnimeUpdateItem[];
      topEpisodes: TopRatedEpisodeItem[];
    }>('anime_updates_cache', cacheKey);
    if (saved && saved.data?.updates?.length > 0) {
      return {
        data: saved.data,
        fromCache: true,
        updatedAt: saved.updatedAt,
      };
    }
    return { data: null, fromCache: false, updatedAt: null };
  }
}
