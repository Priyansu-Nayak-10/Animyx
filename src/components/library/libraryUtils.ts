import type { LibraryStatus } from '@/components/ui/StatusBadge';
import type { NextEpisodeInfo } from '@/lib/anilist/types';
import type { DubStatus } from '@/lib/dubs/mydublist';

export type LibraryTab = 'watching' | 'plan_to_watch' | 'completed' | 'following' | 'dub_watch';
export type SortKey = 'updated' | 'title' | 'rating';
export type LibraryTypeFilter = 'all' | 'movies' | 'series';

export const LIBRARY_PAGE_SIZE = 28;
export const LIBRARY_COMPLETED_PAGE_SIZE = 30;

export function getLibraryPageSize(tab: LibraryTab): number {
  return tab === 'completed' ? LIBRARY_COMPLETED_PAGE_SIZE : LIBRARY_PAGE_SIZE;
}

export function isValidSortKey(value: unknown): value is SortKey {
  return value === 'updated' || value === 'title' || value === 'rating';
}

export function matchesLibraryType(
  format: string | null | undefined,
  typeFilter: LibraryTypeFilter,
): boolean {
  if (typeFilter === 'all') return true;
  const isMovie = (format ?? '').trim().toUpperCase() === 'MOVIE';
  return typeFilter === 'movies' ? isMovie : !isMovie;
}

export function paginateLibraryItems<T>(
  items: T[],
  requestedPage: number,
  pageSize = LIBRARY_PAGE_SIZE,
): { items: T[]; page: number; totalPages: number } {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
  const safePage = Math.max(1, Math.min(Math.trunc(requestedPage) || 1, totalPages));
  const start = (safePage - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    page: safePage,
    totalPages,
  };
}

export type DubWatchLabel = 'Waiting' | 'Dub started' | 'Fully dubbed';

export function getDubWatchLabel(
  dubStatus: DubStatus,
  airingStatus?: string | null,
): DubWatchLabel {
  if (dubStatus === 'none') return 'Waiting';
  const isFinished = airingStatus === 'Finished' || airingStatus === 'FINISHED';
  if (dubStatus === 'full' && isFinished) return 'Fully dubbed';
  return 'Dub started';
}

export const DUB_WATCH_META: Record<
  DubWatchLabel,
  { color: string; bg: string; border: string }
> = {
  Waiting: {
    color: '#c4b5fd',
    bg: 'rgba(19, 19, 28, 0.85)',
    border: 'rgba(196, 181, 253, 0.25)',
  },
  'Dub started': {
    color: '#f0abfc',
    bg: 'rgba(192, 38, 211, 0.25)',
    border: 'rgba(240, 171, 252, 0.5)',
  },
  'Fully dubbed': {
    color: '#4ade80',
    bg: 'rgba(74, 222, 128, 0.16)',
    border: 'rgba(74, 222, 128, 0.45)',
  },
};

export const STATUS_META: Record<
  LibraryStatus,
  { label: string; color: string; bg: string; border: string }
> = {
  watching: {
    label: 'Watching',
    color: '#c4b5fd',
    bg: 'rgba(124, 58, 237, 0.35)',
    border: 'rgba(196, 181, 253, 0.45)',
  },
  plan_to_watch: {
    label: 'Plan to Watch',
    color: '#fbbf24',
    bg: 'rgba(251, 191, 36, 0.16)',
    border: 'rgba(251, 191, 36, 0.45)',
  },
  completed: {
    label: 'Completed',
    color: '#4ade80',
    bg: 'rgba(74, 222, 128, 0.16)',
    border: 'rgba(74, 222, 128, 0.45)',
  },
};

const POSTER_PALETTES: Array<[string, string, string]> = [
  ['#1e1b4b', '#7c3aed', '#c026d3'],
  ['#3b0764', '#c026d3', '#7c3aed'],
  ['#17102b', '#7c3aed', '#c4b5fd'],
  ['#191927', '#4c1d95', '#c026d3'],
];

export function getFallbackGradient(title: string): [string, string, string] {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return POSTER_PALETTES[Math.abs(hash) % POSTER_PALETTES.length];
}

export function getReleaseBadgeMeta(
  airingStatus?: string | null,
  rawStatus?: string | null,
): { label: 'Airing' | 'Upcoming'; color: string; bg: string; border: string } | null {
  const s = (rawStatus ?? airingStatus ?? '').trim().toUpperCase();
  if (s === 'RELEASING' || s === 'HIATUS' || s === 'AIRING') {
    return {
      label: 'Airing',
      color: '#fda4af',
      bg: 'rgba(136, 19, 55, 0.88)',
      border: 'rgba(251, 113, 133, 0.5)',
    };
  }
  if (s === 'NOT_YET_RELEASED' || s === 'NOT YET AIRED') {
    return {
      label: 'Upcoming',
      color: '#22d3ee',
      bg: 'rgba(8, 51, 68, 0.88)',
      border: 'rgba(34, 211, 238, 0.45)',
    };
  }
  return null;
}

export function formatNextEpCountdown(
  nextEpisode: NextEpisodeInfo | null | undefined,
  nowSec: number | null,
  isCompleted: boolean,
): string | null {
  if (isCompleted) return 'Completed';
  if (!nextEpisode || nowSec === null) return null;
  const diffSec = nextEpisode.airingAt - nowSec;
  if (diffSec <= 0) return `EP ${nextEpisode.episode} · airing`;
  const days = Math.floor(diffSec / 86400);
  if (days >= 1) return `EP ${nextEpisode.episode} · in ${days}d`;
  const hours = Math.max(1, Math.floor(diffSec / 3600));
  return `EP ${nextEpisode.episode} · in ${hours}h`;
}
