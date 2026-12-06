export type AnimeStatus = 'plan' | 'watching' | 'completed' | 'dropped';

export interface JikanImageSet {
  image_url?: string;
  small_image_url?: string;
  large_image_url?: string;
}

export interface JikanAnime {
  mal_id: number;
  title: string;
  title_english?: string | null;
  title_japanese?: string | null;
  type?: string | null;
  episodes?: number | null;
  status?: string | null;
  airing?: boolean;
  score?: number | null;
  rank?: number | null;
  popularity?: number | null;
  members?: number | null;
  synopsis?: string | null;
  season?: string | null;
  year?: number | null;
  images?: {
    jpg?: JikanImageSet;
    webp?: JikanImageSet;
  };
  trailer?: {
    youtube_id?: string | null;
    url?: string | null;
    embed_url?: string | null;
  } | null;
  genres?: Array<{ mal_id: number; name: string }>;
  studios?: Array<{ mal_id: number; name: string }>;
  relations?: Array<{
    relation: string;
    entry: Array<{ mal_id: number; type: string; name: string }>;
  }>;
  nextAiring?: { episode: number; airing_at: string } | null;
}

export interface FollowedAnimeRow {
  id: number;
  user_id: string;
  mal_id: number;
  anilist_id: number | null;
  title: string | null;
  status: AnimeStatus;
  next_episode: number;
  airing_time: string | null;
  is_airing: boolean;
  total_episodes: number;
  last_known_episode: number;
  image: string | null;
  user_rating: number | null;
  dub_available: boolean;
  tags: string[];
  updated_at: string;
  created_at: string;
  completed_at: string | null;
}

export interface CustomListRow {
  id: string;
  user_id: string;
  name: string;
  color: string;
  created_at: string;
}

export interface CustomListItemRow {
  list_id: string;
  mal_id: number;
  tags: string[];
  added_at: string;
}

export interface NotificationRow {
  id: number;
  user_id: string;
  event_key: string;
  type: string;
  mal_id: number | null;
  message: string;
  payload: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface UserProfileRow {
  user_id: string;
  name: string | null;
  bio: string | null;
  avatar: string | null;
  banner: string | null;
  mal: string | null;
  al: string | null;
  updated_at: string;
}

export interface UserSettingsRow {
  user_id: string;
  dark_theme: boolean;
  notifications: boolean;
  autoplay: boolean;
  data_saver: boolean;
  title_lang: 'english' | 'romaji' | 'japanese';
  default_status: 'plan' | 'watching';
  accent_color: string;
  updated_at: string;
}

export interface UserNotificationPrefsRow {
  user_id: string;
  channels: { in_app: boolean; web_push: boolean; telegram: boolean };
  events: {
    new_episode: boolean;
    premiere: boolean;
    sequel_announced: boolean;
    sequel_airing: boolean;
    finished_airing: boolean;
    dub_available: boolean;
    schedule_delay: boolean;
    weekly_digest: boolean;
  };
  quiet_hours_enabled: boolean;
  quiet_start: string;
  quiet_end: string;
  timezone: string;
}

export interface AniListCalendarEntry {
  episode: number;
  airingAt: number;
  media: {
    id: number;
    idMal: number | null;
    episodes: number | null;
    status: string | null;
    title?: { english?: string | null; romaji?: string | null };
    coverImage?: { large?: string | null; medium?: string | null };
    genres?: string[];
  };
}
