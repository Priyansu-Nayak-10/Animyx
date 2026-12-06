'use client';

import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Star } from 'lucide-react';
import type { JikanAnime } from '@/lib/jikan/types';
import { getAnimeTitle, getPosterUrl } from '@/lib/utils';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface AnimeCardProps {
  anime: JikanAnime;
  index?: number;
}

export function AnimeCard({ anime, index = 0 }: AnimeCardProps) {
  const { entries } = useLibrary();
  const entry = entries.get(anime.mal_id);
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
        href={`/anime/${anime.mal_id}`}
        className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-[#A78BFA]"
      >
        <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-[#2A2A38] bg-[#14141C] transition-colors group-hover:border-[#A78BFA]/50">
          {poster ? (
            <Image
              src={poster}
              alt={title}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 18vw"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-[#9A9AB0]">No poster</div>
          )}

          {/* Top-left score badge */}
          {typeof anime.score === 'number' && anime.score > 0 && (
            <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-[#0B0B10]/85 px-2.5 py-1 text-[11px] font-semibold text-[#F2F2F7] backdrop-blur-md tabular-nums">
              <Star className="h-3 w-3 fill-[#FBBF24] text-[#FBBF24]" aria-hidden="true" />
              {anime.score.toFixed(1)}
            </div>
          )}

          {/* Top-right library status */}
          {entry && (
            <div className="absolute top-2.5 right-2.5">
              <StatusBadge status={entry.status} className="backdrop-blur-md" />
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0B0B10]/90 via-[#0B0B10]/30 to-transparent" />
        </div>

        <div className="mt-2.5 space-y-0.5 px-0.5">
          <h3 className="line-clamp-2 text-sm font-medium leading-snug text-[#F2F2F7] transition-colors group-hover:text-[#A78BFA]">
            {title}
          </h3>
          <p className="text-xs text-[#9A9AB0] tabular-nums">
            {anime.type || 'TV'}
            {anime.episodes ? ` • ${anime.episodes} ep` : ''}
          </p>
        </div>
      </Link>
    </motion.div>
  );
}
