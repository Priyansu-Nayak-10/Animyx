export interface JikanImage {
  image_url?: string | null;
  small_image_url?: string | null;
  large_image_url?: string | null;
}

export interface JikanNamedEntity {
  mal_id: number;
  name: string;
  type?: string;
}

export interface JikanAnime {
  mal_id: number;
  url?: string;
  title: string;
  title_english?: string | null;
  title_japanese?: string | null;
  type?: string | null;
  source?: string | null;
  episodes?: number | null;
  status?: string | null;
  airing?: boolean;
  aired?: { string?: string | null };
  broadcast?: {
    day?: string | null;
    time?: string | null;
    timezone?: string | null;
    string?: string | null;
  } | null;
  duration?: string | null;
  rating?: string | null;
  score?: number | null;
  scored_by?: number | null;
  rank?: number | null;
  popularity?: number | null;
  members?: number | null;
  synopsis?: string | null;
  season?: string | null;
  year?: number | null;
  images?: {
    jpg?: JikanImage;
    webp?: JikanImage;
  };
  trailer?: {
    youtube_id?: string | null;
    url?: string | null;
    embed_url?: string | null;
    images?: { maximum_image_url?: string | null; large_image_url?: string | null };
  } | null;
  genres?: JikanNamedEntity[];
  studios?: JikanNamedEntity[];
  streaming?: Array<{ name: string; url: string }>;
  relations?: Array<{
    relation: string;
    entry: Array<{ mal_id: number; type: string; name: string }>;
  }>;
}

export interface JikanCharacterItem {
  character: {
    mal_id: number;
    name: string;
    images?: { jpg?: { image_url?: string | null }; webp?: { image_url?: string | null } };
  };
  role: string;
}

export interface JikanRecommendationItem {
  entry: {
    mal_id: number;
    title: string;
    images?: { jpg?: JikanImage; webp?: JikanImage };
  };
  votes: number;
}

export interface JikanGenre {
  mal_id: number;
  name: string;
  count?: number;
}

export interface JikanPagination {
  last_visible_page: number;
  has_next_page: boolean;
  current_page: number;
  items?: { count: number; total: number; per_page: number };
}
