export type AnimeStatus =
  | 'Not yet aired'
  | 'Airing'
  | 'Finished'
  | 'Cancelled'
  | 'Hiatus';

export type AniListMediaStatus =
  | 'NOT_YET_RELEASED'
  | 'RELEASING'
  | 'FINISHED'
  | 'CANCELLED'
  | 'HIATUS';

export type AniListSeason = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';

export interface NextEpisodeInfo {
  episode: number;
  airingAt: number;
}

export interface FuzzyDate {
  year: number | null;
  month: number | null;
  day: number | null;
}

export interface Anime {
  id: number;
  malId: number | null;
  title: string;
  titleRomaji: string;
  image: string;
  banner: string | null;
  synopsis: string;
  score: number | null;
  format: string | null;
  episodes: number | null;
  duration: number | null;
  status: AnimeStatus;
  rawStatus: AniListMediaStatus | null;
  season: string | null;
  year: number | null;
  startDate?: FuzzyDate | null;
  genres: string[];
  studios: string[];
  nextEpisode: NextEpisodeInfo | null;
}

export interface AnimeRelation {
  id: number;
  malId: number | null;
  relationType: string;
  title: string;
  format: string | null;
  type: string | null;
  status: AnimeStatus;
  rawStatus: AniListMediaStatus | null;
  image: string;
}

export interface AnimeRecommendation {
  id: number;
  malId?: number | null;
  title: string;
  image: string;
  score: number | null;
  format: string | null;
  status?: AnimeStatus;
  rawStatus?: AniListMediaStatus | null;
}

export interface AnimeCharacter {
  id: number;
  name: string;
  role: string;
  image: string;
}

export interface AnimeExternalLink {
  site: string;
  url: string;
  type: string | null;
}

export interface AnimeTrailer {
  id: string;
  site: string;
}

export interface AnimeRanking {
  rank: number;
  type: string;
  context: string;
  allTime: boolean;
}

export interface AnimeDetail extends Anime {
  relations: AnimeRelation[];
  recommendations: AnimeRecommendation[];
  characters: AnimeCharacter[];
  externalLinks: AnimeExternalLink[];
  trailer: AnimeTrailer | null;
  rankings: AnimeRanking[];
  popularity: number | null;
}

export interface AiringScheduleEntry {
  id: number;
  episode: number;
  airingAt: number;
  media: Anime;
}

export interface AniListPageInfo {
  total: number;
  currentPage: number;
  lastPage: number;
  hasNextPage: boolean;
  perPage: number;
}
