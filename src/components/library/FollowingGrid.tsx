'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { BellOff, Calendar } from 'lucide-react';
import { useLibrary, type ReleaseFollowEntry } from '@/components/providers/LibraryProvider';
import { useDubStatus } from '@/lib/dubs/useDubStatus';
import { CardStatusBadge, SubDubBadges, hasAnimeReleasedEpisode } from '@/components/ui/CardStatusBadge';
import { Paginator } from '@/components/discover/Paginator';
import { formatStartDateLabel } from '@/lib/utils';
import { getFallbackGradient } from './libraryUtils';

export const FOLLOWING_PAGE_SIZE = 18;

export function sortAndPaginateFollows(
  items: ReleaseFollowEntry[],
  page = 1,
  perPage = FOLLOWING_PAGE_SIZE,
): {
  visible: ReleaseFollowEntry[];
  currentPage: number;
  totalPages: number;
  totalItems: number;
} {
  const sorted = [...items].sort((a, b) => {
    const aHas = Boolean(a.start_date);
    const bHas = Boolean(b.start_date);
    if (aHas && bHas) {
      const cmp = (a.start_date ?? '').localeCompare(b.start_date ?? '');
      if (cmp !== 0) return cmp;
    } else if (aHas !== bHas) {
      return aHas ? -1 : 1;
    }
    const aTime = a.created_at ? Date.parse(a.created_at) : 0;
    const bTime = b.created_at ? Date.parse(b.created_at) : 0;
    return bTime - aTime;
  });

  const totalItems = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
  const currentPage = Math.min(Math.max(1, Math.trunc(page)), totalPages);
  const start = (currentPage - 1) * perPage;

  return {
    visible: sorted.slice(start, start + perPage),
    currentPage,
    totalPages,
    totalItems,
  };
}

function FollowingCard({
  follow,
  failed,
  onImageError,
  onUnfollow,
}: {
  follow: ReleaseFollowEntry;
  failed: boolean;
  onImageError: (id: number) => void;
  onUnfollow: (entry: ReleaseFollowEntry) => void;
}) {
  const { entries } = useLibrary();
  const libEntry = entries.get(follow.anilist_id);
  const dubStatus = useDubStatus(follow.mal_id);
  const hasSub = hasAnimeReleasedEpisode({ status: follow.airing_status });
  const hasDub = dubStatus === 'full' || dubStatus === 'partial';
  const title = follow.title || `Anime #${follow.anilist_id}`;
  const [g1, g2, g3] = getFallbackGradient(title);
  const dateLabel = follow.start_date
    ? formatStartDateLabel(follow.start_date)
    : 'Date TBA';
  const showImg = Boolean(follow.image_url) && !failed;
  const displayScore = libEntry?.rating ?? libEntry?.score ?? null;

  return (
    <div className="group flex flex-col">
      <div className="relative">
        <Link
          href={`/anime/${follow.anilist_id}`}
          className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
        >
          <div
            className="ax-cut-poster relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/10 transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none"
            style={{
              background: `linear-gradient(155deg, ${g1}, ${g2} 65%, ${g3})`,
            }}
          >
            {showImg ? (
              <Image
                src={follow.image_url!}
                alt={title}
                fill
                unoptimized
                sizes="(max-width: 640px) 45vw, (max-width: 1024px) 22vw, 180px"
                className="object-cover"
                onError={() => onImageError(follow.anilist_id)}
              />
            ) : (
              <span className="absolute bottom-2 left-2.5 font-[family-name:var(--font-display)] text-5xl leading-none text-white/20">
                {title.slice(0, 1).toUpperCase()}
              </span>
            )}
            {typeof displayScore === 'number' && displayScore > 0 && (
              <span className="pointer-events-none absolute top-2 left-2 z-10 rounded-full border border-[rgba(196,181,253,0.12)] bg-[rgba(10,10,15,0.72)] px-2 py-0.5 text-[10px] font-semibold text-[#f5f3ff] backdrop-blur-md tabular-nums">
                <span className="text-[#fbbf24]">★</span> {displayScore.toFixed(1)}
              </span>
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0a0a0f]/90 to-transparent" />
            <div className="absolute bottom-2 left-2 flex flex-wrap items-center gap-1">
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/40 bg-[#0a0a0f]/85 px-2 py-0.5 text-[10px] font-semibold text-sky-300 backdrop-blur-md">
                <Calendar className="h-3 w-3" aria-hidden="true" />
                <span>{dateLabel}</span>
              </span>
              <SubDubBadges hasSub={hasSub} hasDub={hasDub} compact />
            </div>
          </div>
        </Link>

        <div className="absolute top-2 right-2 z-20 flex items-center gap-1">
          {libEntry && <CardStatusBadge status={libEntry.status} iconOnly />}
          <button
            type="button"
            aria-label={`Unfollow ${title}`}
            onClick={() => onUnfollow(follow)}
            className="relative inline-flex min-h-7 items-center gap-1 rounded-full border border-white/15 bg-[#0a0a0f]/85 px-2.5 py-0.5 text-[10px] font-semibold text-[#f5f3ff] backdrop-blur-md transition-colors hover:border-[#7f2a2a] hover:bg-[#1a1114] hover:text-[#fca5a5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer after:absolute after:-inset-2 after:content-['']"
          >
            <BellOff className="h-3 w-3" aria-hidden="true" />
            <span>Unfollow</span>
          </button>
        </div>
      </div>

      <Link
        href={`/anime/${follow.anilist_id}`}
        className="mt-2.5 block px-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
      >
        <h3
          title={title}
          className="truncate text-[0.88rem] font-semibold leading-[1.25] text-[#f5f3ff] transition-colors group-hover:text-[#c4b5fd]"
        >
          {title}
        </h3>
        <p className="mt-[3px] truncate text-[0.78rem] text-[#938fb8] tabular-nums">
          {follow.format === 'TV_SHORT' ? 'TV Short' : follow.format || 'TV'}
          {follow.episodes_total ? ` · ${follow.episodes_total} eps` : ''}
        </p>
      </Link>
    </div>
  );
}
interface FollowingGridProps {
  items: ReleaseFollowEntry[];
  currentPage: number;
  onPageChange: (page: number) => void;
  onUnfollow: (entry: ReleaseFollowEntry) => void;
}

export function FollowingGrid({
  items,
  currentPage,
  onPageChange,
  onUnfollow,
}: FollowingGridProps) {
  const [failedImages, setFailedImages] = useState<Set<number>>(() => new Set());
  const { visible, currentPage: safePage, totalPages } = sortAndPaginateFollows(
    items,
    currentPage,
  );

  return (
    <div className="mt-[26px] space-y-6">
      <div className="grid grid-cols-2 gap-x-[18px] gap-y-[26px] sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {visible.map((follow) => (
          <FollowingCard
            key={follow.anilist_id}
            follow={follow}
            failed={failedImages.has(follow.anilist_id)}
            onImageError={(id) => setFailedImages((prev) => new Set(prev).add(id))}
            onUnfollow={onUnfollow}
          />
        ))}
      </div>

      {totalPages > 1 && (
        <Paginator
          mode="exact"
          currentPage={safePage}
          totalPages={totalPages}
          hasNextPage={safePage < totalPages}
          onPageChange={onPageChange}
        />
      )}
    </div>
  );
}
