import type { AnimeStatus, AniListMediaStatus, NextEpisodeInfo } from '@/lib/anilist/types';
import type { DubStatus } from '@/lib/dubs/mydublist';

export interface AudioLabelsInput {
  status: AnimeStatus;
  rawStatus: AniListMediaStatus | null;
  episodes: number | null;
  nextEpisode: NextEpisodeInfo | null;
}

export interface AudioLabelsResult {
  sub: string | null;
  dub: string | null;
  dubTitle?: string;
}

const AIRING_DUB_TOOLTIP = 'English dub exists. Dubbed episode count is not tracked.';

export function getAudioLabels(
  anime: AudioLabelsInput,
  dubStatus: DubStatus,
): AudioLabelsResult {
  const isUpcoming =
    anime.rawStatus === 'NOT_YET_RELEASED' || anime.status === 'Not yet aired';
  const isFinished =
    anime.rawStatus === 'FINISHED' || anime.status === 'Finished';
  const isAiring =
    anime.rawStatus === 'RELEASING' || anime.status === 'Airing';

  if (isUpcoming) {
    return { sub: null, dub: null };
  }

  let sub: string | null;
  if (isFinished) {
    sub = anime.episodes ? `SUB ${anime.episodes} eps` : 'SUB';
  } else if (isAiring) {
    const aired = anime.nextEpisode ? Math.max(0, anime.nextEpisode.episode - 1) : null;
    if (aired === 0) {
      sub = null;
    } else if (aired !== null && aired > 0) {
      sub = `SUB ${aired} eps`;
    } else {
      sub = 'SUB';
    }
  } else {
    sub = 'SUB';
  }

  if (dubStatus === 'none') {
    return { sub, dub: 'No English dub listed' };
  }

  if (dubStatus === 'partial') {
    return { sub, dub: 'DUB Partial' };
  }

  // dubStatus === 'full'
  if (isFinished && anime.episodes) {
    return {
      sub,
      dub: `DUB ${anime.episodes} eps`,
    };
  }

  return {
    sub,
    dub: isAiring ? 'DUB ongoing' : 'DUB',
    dubTitle: AIRING_DUB_TOOLTIP,
  };
}
