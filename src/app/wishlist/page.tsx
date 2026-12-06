'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Bell, Bookmark, Trash2 } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AlertToggle } from '@/components/anime/AlertToggle';
import { LIBRARY_STATUSES, type LibraryStatus } from '@/components/ui/StatusBadge';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';

function formatAiringLabel(raw: string | null): { label: string; colorClass: string } {
  const val = (raw || '').toLowerCase();
  if (val === 'airing' || val.includes('currently') || val === 'releasing') {
    return { label: 'Airing', colorClass: 'border-[#60A5FA]/35 bg-[#60A5FA]/15 text-[#60A5FA]' };
  }
  if (val.includes('not yet')) {
    return { label: 'Not yet aired', colorClass: 'border-[#FBBF24]/35 bg-[#FBBF24]/15 text-[#FBBF24]' };
  }
  if (val.includes('finished')) {
    return { label: 'Finished', colorClass: 'border-[#4ADE80]/35 bg-[#4ADE80]/15 text-[#4ADE80]' };
  }
  return { label: raw || 'Unknown', colorClass: 'border-[#2A2A38] bg-[#1C1C27] text-[#9A9AB0]' };
}

export default function WishlistPage() {
  const { wishlist, dataLoading, updateWishlistAlerts, moveWishlistToLibrary, toggleWishlist } = useLibrary();
  const [moveStatuses, setMoveStatuses] = useState<Map<number, LibraryStatus>>(new Map());

  const items = Array.from(wishlist.values());

  if (dataLoading && items.length === 0) {
    return <AnimeRowSkeleton count={6} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#F2F2F7]">Wishlist</h1>
          <p className="text-sm text-[#9A9AB0]">Track upcoming releases and configure per-title alerts.</p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[#2A2A38] bg-[#14141C] px-3.5 py-1.5 text-xs text-[#9A9AB0]">
          <Bell className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
          <span>You&apos;ll get alerts in your inbox and on Telegram if connected</span>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex min-h-[42vh] flex-col items-center justify-center rounded-2xl border border-dashed border-[#2A2A38] bg-[#14141C] p-8 text-center">
          <Bookmark className="mb-3 h-8 w-8 text-[#9A9AB0]" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-[#F2F2F7]">Your wishlist is empty</h2>
          <p className="mt-1 text-sm text-[#9A9AB0]">Save upcoming or interesting anime from Discover or any detail page.</p>
          <Link
            href="/discover"
            className="accent-gradient mt-4 inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-semibold text-white"
          >
            Explore Discover
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {items.map((item) => {
            const title = item.title || `Anime #${item.anilist_id}`;
            const statusMeta = formatAiringLabel(item.airing_status);
            const selectedStatus = moveStatuses.get(item.anilist_id) ?? 'watching';

            return (
              <div
                key={item.anilist_id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#2A2A38] bg-[#14141C] p-5"
              >
                <div className="flex gap-4">
                  <Link href={`/anime/${item.anilist_id}`} className="relative h-28 w-20 shrink-0 overflow-hidden rounded-xl bg-[#1C1C27]">
                    {item.image_url && (
                      <Image src={item.image_url} alt={title} fill sizes="80px" className="object-cover" />
                    )}
                  </Link>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/anime/${item.anilist_id}`} className="line-clamp-2 text-base font-semibold text-[#F2F2F7] hover:text-[#A78BFA]">
                        {title}
                      </Link>
                      <button
                        type="button"
                        aria-label={`Remove ${title} from wishlist`}
                        onClick={() => void toggleWishlist(item.anilist_id)}
                        className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#2A2A38] bg-[#1C1C27] text-[#F87171] hover:bg-[#F87171]/10 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.colorClass}`}>
                        {statusMeta.label}
                      </span>
                      <span className="text-[#9A9AB0] tabular-nums">
                        {item.format || 'TV'} {item.episodes_total ? `• ${item.episodes_total} eps` : ''}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 3 Alert Toggles */}
                <div className="space-y-2">
                  <AlertToggle
                    label="New release"
                    description="Notify when new episodes air"
                    checked={item.alert_new_release}
                    onChange={(v) => void updateWishlistAlerts(item.anilist_id, { alert_new_release: v })}
                  />
                  <AlertToggle
                    label="Next season announced"
                    description="Notify on sequel announcements"
                    checked={item.alert_next_season}
                    onChange={(v) => void updateWishlistAlerts(item.anilist_id, { alert_next_season: v })}
                  />
                  <AlertToggle
                    label="Finished airing"
                    description="Notify when full season completes"
                    checked={item.alert_finished}
                    onChange={(v) => void updateWishlistAlerts(item.anilist_id, { alert_finished: v })}
                  />
                </div>

                {/* Move to Library */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2A2A38] pt-3">
                  <select
                    aria-label={`Library status for ${title}`}
                    value={selectedStatus}
                    onChange={(e) =>
                      setMoveStatuses((prev) => new Map(prev).set(item.anilist_id, e.target.value as LibraryStatus))
                    }
                    className="h-11 rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3 text-xs text-[#F2F2F7]"
                  >
                    {LIBRARY_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => void moveWishlistToLibrary(item.anilist_id, selectedStatus)}
                    className="accent-gradient inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer"
                  >
                    <span>Move to library</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
