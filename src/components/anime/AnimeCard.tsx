'use client';

import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Plus, Star } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { getAnimeTitle, getPosterUrl } from '@/lib/utils';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface AnimeCardProps {
  anime: Anime;
  index?: number;
  showQuickAdd?: boolean;
}

export function AnimeCard({ anime, index = 0, showQuickAdd = false }: AnimeCardProps) {
  const { entries, saveLibraryStatus } = useLibrary();
  const entry = entries.get(anime.id);
  const title = getAnimeTitle(anime);
  const poster = getPosterUrl(anime);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.03, 0.25) }}
      whileHover={{ y: -4 }}
      className="group"
    >
      <Link
        href={`/anime/${anime.id}`}
        className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-accent"
      >
        <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-border bg-surface transition-colors group-hover:border-accent/50">
          {poster ? (
            <Image
              src={poster}
              alt={title}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 18vw"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-muted">No poster</div>
          )}

          {/* Top-left score badge */}
          {typeof anime.score === 'number' && anime.score > 0 && (
            <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-bg/85 px-2.5 py-1 text-[11px] font-semibold text-text backdrop-blur-md tabular-nums">
              <Star className="h-3 w-3 fill-status-plan text-status-plan" aria-hidden="true" />
              {anime.score.toFixed(1)}
            </div>
          )}

          {/* Top-right library status */}
          {entry && (
            <div className="absolute top-2.5 right-2.5">
              <StatusBadge status={entry.status} className="backdrop-blur-md" />
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-bg/90 via-bg/30 to-transparent" />
        </div>

        <div className="mt-2.5 flex items-start justify-between gap-2 px-0.5">
          <div className="min-w-0 flex-1 space-y-0.5">
            <h3 className="line-clamp-2 text-sm font-medium leading-snug text-text transition-colors group-hover:text-accent">
              {title}
            </h3>
            <p className="text-xs text-muted tabular-nums">
              {anime.format || 'TV'}
              {anime.episodes ? ` • ${anime.episodes} ep` : ''}
            </p>
          </div>
          {showQuickAdd && !entry && (
            <button
              type="button"
              aria-label={`Quick add ${title} to library`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void saveLibraryStatus(anime.id, 'plan_to_watch', {
                  mal_id: anime.malId ?? null,
                  title,
                  image_url: poster || null,
                  format: anime.format ?? null,
                  episodes_total: anime.episodes ?? null,
                  duration_minutes: anime.duration ?? null,
                  score: anime.score ?? null,
                  genres: anime.genres ?? [],
                  airing_status: anime.status ?? null,
                });
              }}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-elevated text-text transition-colors hover:border-accent/60 hover:text-accent cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </Link>
    </motion.div>
  );
}
