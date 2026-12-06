import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { JikanAnime } from './jikan/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getAnimeTitle(anime: Pick<JikanAnime, 'title' | 'title_english'>): string {
  return anime.title_english || anime.title;
}

export function getPosterUrl(anime: Pick<JikanAnime, 'images'>): string {
  return (
    anime.images?.webp?.large_image_url ||
    anime.images?.jpg?.large_image_url ||
    anime.images?.webp?.image_url ||
    anime.images?.jpg?.image_url ||
    ''
  );
}
