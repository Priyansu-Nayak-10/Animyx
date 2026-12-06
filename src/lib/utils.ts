import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Anime } from './anilist/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getAnimeTitle(anime: Pick<Anime, 'title' | 'titleRomaji'>): string {
  return anime.title || anime.titleRomaji || 'Unknown';
}

export function getPosterUrl(anime: Pick<Anime, 'image'>): string {
  return anime.image || '';
}
