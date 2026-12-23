import type { AniListMediaStatus, FuzzyDate } from '@/lib/anilist/types';

export type SeriesChainStatus = 'complete' | 'incomplete' | 'oversized' | 'error';

export const MAX_CHAIN_SIZE = 30;
export const MAIN_SEASON_FORMATS = new Set(['TV', 'ONA']);
export const CHAIN_BRIDGE_FORMATS = new Set([
  'TV',
  'ONA',
  'MOVIE',
  'OVA',
  'SPECIAL',
  'TV_SHORT',
]);

export interface ChainNodeBrief {
  id: number;
  titleEnglish: string | null;
  titleRomaji: string | null;
  format: string | null;
  rawStatus: AniListMediaStatus | null;
  episodes: number | null;
  year: number | null;
  startDate: FuzzyDate | null;
  imageUrl: string | null;
}

export interface ChainRelationEdge {
  relationType: 'PREQUEL' | 'SEQUEL';
  node: ChainNodeBrief;
}

export interface ChainNodeWithRelations extends ChainNodeBrief {
  /** False if AniList omitted relations/edges in a partial response. */
  relationsComplete: boolean;
  edges: ChainRelationEdge[];
}

export interface SeriesMemberRecord {
  anilist_id: number;
  title: string;
  format: string | null;
  raw_status: AniListMediaStatus | null;
  episodes: number | null;
  year: number | null;
  start_date_key: number | null;
  image_url: string | null;
  position: number;
  is_main_season: boolean;
}

export interface BuiltSeriesChain {
  seedIds: number[];
  rootAnilistId: number;
  title: string;
  chainStatus: SeriesChainStatus;
  hasOngoing: boolean;
  releasedSeasonCount: number;
  /** Empty unless chainStatus === 'complete'. */
  members: SeriesMemberRecord[];
  reason?: string;
}

export interface ClientSeriesInfo {
  rootAnilistId: number;
  title: string;
  hasOngoing: boolean;
  releasedSeasonCount: number;
  members: SeriesMemberRecord[];
}

export interface GroupableLibraryEntry {
  anilist_id: number;
  title: string | null;
  rating: number | null;
  tags: string[];
  format: string | null;
  updated_at: string;
}

export interface LibraryCardGroup<T extends GroupableLibraryEntry> {
  kind: 'stack' | 'single';
  key: string;
  seriesRootId: number | null;
  title: string;
  /** Main completed seasons in chronological chain order (1 entry for 'single'). */
  entries: T[];
  /** Latest updated_at across entries in this item. */
  latestUpdatedAt: string;
  /** Average rating across rated entries only, or null if none are rated. */
  averageRating: number | null;
  /** Released TV/ONA season count for stacks (from series metadata). */
  releasedSeasonCount: number;
  /** Main seasons metadata when part of a complete series stack. */
  seriesMembers: SeriesMemberRecord[];
}

export interface SeriesExtraItem {
  id: number;
  title: string;
  format: string | null;
  relationLabel: string;
  rawStatus: AniListMediaStatus | null;
  episodes: number | null;
  year: number | null;
  imageUrl: string | null;
}
