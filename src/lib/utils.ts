import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Anime, FuzzyDate } from './anilist/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getAnimeTitle(anime: Pick<Anime, 'title' | 'titleRomaji'>): string {
  return anime.title || anime.titleRomaji || 'Unknown';
}

export function getPosterUrl(anime: Pick<Anime, 'image'>): string {
  return anime.image || '';
}

export function stripHtmlTags(raw?: string | null): string {
  if (!raw) return '';
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function getAnimeSynopsis(anime: Anime): string {
  const clean = stripHtmlTags(anime.synopsis);
  if (clean) return clean;
  const parts = [
    anime.format || 'Anime',
    anime.year ? String(anime.year) : null,
    anime.studios?.[0] || null,
    ...(anime.genres ?? []).slice(0, 2),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'Anime series on Animyx.';
}

export function formatStartDateString(d?: FuzzyDate | null): string | null {
  if (!d?.year) return null;
  const y = String(d.year).padStart(4, '0');
  if (!d.month) return y;
  const m = String(d.month).padStart(2, '0');
  if (!d.day) return `${y}-${m}`;
  const day = String(d.day).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatStartDateLabel(startDateStr?: string | null): string {
  if (!startDateStr) return 'TBA';
  const parts = startDateStr.split('-').map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return dt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
  if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) {
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, 1));
    return dt.toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
  return startDateStr;
}
