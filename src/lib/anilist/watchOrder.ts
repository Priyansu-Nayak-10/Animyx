import { unstable_cache } from 'next/cache';
import { anilistQuery } from './client';
import type { AnimeDetail, AnimeStatus, FuzzyDate } from './types';

function mapStatus(raw: string | null | undefined): AnimeStatus {
  switch (raw) {
    case 'FINISHED':
      return 'Finished';
    case 'RELEASING':
      return 'Airing';
    case 'NOT_YET_RELEASED':
      return 'Not yet aired';
    case 'CANCELLED':
      return 'Cancelled';
    case 'HIATUS':
      return 'Hiatus';
    default:
      return 'Finished';
  }
}

export interface WatchOrderItem {
  id: number;
  malId?: number | null;
  score?: number | null;
  title: string;
  format: string | null;
  status: AnimeStatus;
  episodes: number | null;
  startDate: FuzzyDate | null;
  year: number | null;
  image: string;
  relationLabel: string;
}

const CHAIN_RELATIONS = new Set(['PREQUEL', 'SEQUEL']);
const INCLUDED_RELATIONS = new Set([
  'PREQUEL',
  'SEQUEL',
  'SIDE_STORY',
  'SUMMARY',
  'SPIN_OFF',
  'PARENT',
]);
const ANIME_FORMATS = new Set(['TV', 'TV_SHORT', 'MOVIE', 'OVA', 'ONA', 'SPECIAL']);
const MAX_NODE_FETCHES = 18;
const WATCH_ORDER_REVALIDATE = 86400; // 24h

interface RawWatchNode {
  id: number;
  idMal?: number | null;
  averageScore?: number | null;
  type: string | null;
  format: string | null;
  status: string | null;
  episodes: number | null;
  seasonYear: number | null;
  startDate: FuzzyDate | null;
  title: { english?: string | null; romaji?: string | null } | null;
  coverImage: { large?: string | null } | null;
  relations?: {
    edges: Array<{
      relationType: string;
      node: RawWatchNode | null;
    }>;
  } | null;
}

const WATCH_NODE_QUERY = `
  query WatchOrderNode($id: Int) {
    Media(id: $id, type: ANIME, isAdult: false) {
      id
      idMal
      averageScore
      type
      format
      status
      episodes
      seasonYear
      startDate {
        year
        month
        day
      }
      title {
        english
        romaji
      }
      coverImage {
        large
      }
      relations {
        edges {
          relationType
          node {
            id
            idMal
            averageScore
            type
            format
            status
            episodes
            seasonYear
            startDate {
              year
              month
              day
            }
            title {
              english
              romaji
            }
            coverImage {
              large
            }
          }
        }
      }
    }
  }
`;

function formatRel(relType: string): string {
  return relType
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function dateSortKey(date: FuzzyDate | null, yearFallback: number | null): number {
  const year = date?.year ?? yearFallback;
  if (!year) return Number.MAX_SAFE_INTEGER;
  const month = date?.month ?? 13;
  const day = date?.day ?? 32;
  return year * 10_000 + month * 100 + day;
}

async function fetchWatchNode(id: number): Promise<RawWatchNode | null> {
  try {
    const data = await anilistQuery<{ Media: RawWatchNode | null }>(
      'WatchOrderNode',
      WATCH_NODE_QUERY,
      { id },
      WATCH_ORDER_REVALIDATE,
    );
    return data.Media ?? null;
  } catch {
    return null;
  }
}

async function buildWatchOrder(rootAnime: AnimeDetail): Promise<WatchOrderItem[]> {
  const collected = new Map<number, WatchOrderItem>();
  const visited = new Set<number>();
  const queue: Array<{ id: number; expandChain: boolean }> = [
    { id: rootAnime.id, expandChain: true },
  ];

  // Seed root anime immediately
  collected.set(rootAnime.id, {
    id: rootAnime.id,
    malId: rootAnime.malId ?? null,
    score: rootAnime.score ?? null,
    title: rootAnime.title || rootAnime.titleRomaji,
    format: rootAnime.format,
    status: rootAnime.status,
    episodes: rootAnime.episodes,
    startDate: rootAnime.startDate ?? null,
    year: rootAnime.year,
    image: rootAnime.image,
    relationLabel: 'Current',
  });

  let fetchCount = 0;

  while (queue.length > 0 && fetchCount < MAX_NODE_FETCHES) {
    const current = queue.shift()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);

    fetchCount += 1;
    const node = await fetchWatchNode(current.id);
    if (!node) continue;

    for (const edge of node.relations?.edges ?? []) {
      const target = edge.node;
      if (!target) continue;
      if (target.type !== 'ANIME') continue;
      if (target.format && !ANIME_FORMATS.has(target.format)) continue;
      if (!INCLUDED_RELATIONS.has(edge.relationType)) continue;

      const isChain = CHAIN_RELATIONS.has(edge.relationType);
      // Include non-chain specials/movies/side-stories only when directly attached to a chain node
      if (!current.expandChain && !isChain) continue;

      if (!collected.has(target.id)) {
        collected.set(target.id, {
          id: target.id,
          malId: target.idMal ?? null,
          score:
            typeof target.averageScore === 'number' && target.averageScore > 0
              ? Math.round((target.averageScore / 10) * 10) / 10
              : null,
          title:
            target.title?.english ||
            target.title?.romaji ||
            `Anime #${target.id}`,
          format: target.format ?? null,
          status: mapStatus(target.status),
          episodes: target.episodes ?? null,
          startDate: target.startDate ?? null,
          year: target.startDate?.year ?? target.seasonYear ?? null,
          image: target.coverImage?.large ?? '',
          relationLabel: formatRel(edge.relationType),
        });
      }

      if (isChain && !visited.has(target.id)) {
        queue.push({ id: target.id, expandChain: true });
      }
    }
  }

  if (collected.size <= 1) {
    return [];
  }

  return Array.from(collected.values()).sort((a, b) => {
    const ka = dateSortKey(a.startDate, a.year);
    const kb = dateSortKey(b.startDate, b.year);
    if (ka !== kb) return ka - kb;
    return a.id - b.id;
  });
}

export function getAnimeWatchOrder(anime: AnimeDetail): Promise<WatchOrderItem[]> {
  const cached = unstable_cache(
    () => buildWatchOrder(anime),
    ['anime-watch-order', String(anime.id)],
    { revalidate: WATCH_ORDER_REVALIDATE },
  );
  return cached();
}
