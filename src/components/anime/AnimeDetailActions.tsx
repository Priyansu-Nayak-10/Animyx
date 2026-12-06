'use client';

import { Bookmark, Check } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AddToListMenu } from './AddToListMenu';
import { AlertToggle } from './AlertToggle';
import { cn } from '@/lib/utils';

export function AnimeDetailActions({ malId }: { malId: number }) {
  const { wishlist, toggleWishlist, updateWishlistAlerts } = useLibrary();
  const wish = wishlist.get(malId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <AddToListMenu malId={malId} variant="primary" />

        <button
          type="button"
          onClick={() => void toggleWishlist(malId)}
          className={cn(
            'inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors cursor-pointer',
            wish
              ? 'border-[#A78BFA]/60 bg-[#7C3AED]/15 text-[#A78BFA]'
              : 'border-[#2A2A38] bg-[#1C1C27] text-[#F2F2F7] hover:border-[#A78BFA]/50',
          )}
        >
          {wish ? <Check className="h-4 w-4" aria-hidden="true" /> : <Bookmark className="h-4 w-4" aria-hidden="true" />}
          <span>{wish ? 'In wishlist' : 'Add to wishlist'}</span>
        </button>
      </div>

      <div className="space-y-2.5">
        <p className="text-xs font-semibold tracking-wider text-[#9A9AB0] uppercase">Release Alerts</p>
        <div className="grid gap-2.5 md:grid-cols-3">
          <AlertToggle
            label="New release"
            description="Notify when new episodes air"
            checked={wish?.alert_new_release ?? false}
            onChange={(val) => void updateWishlistAlerts(malId, { alert_new_release: val })}
          />
          <AlertToggle
            label="Next season announced"
            description="Notify on sequel announcements"
            checked={wish?.alert_next_season ?? false}
            onChange={(val) => void updateWishlistAlerts(malId, { alert_next_season: val })}
          />
          <AlertToggle
            label="Finished airing"
            description="Notify when full season completes"
            checked={wish?.alert_finished ?? false}
            onChange={(val) => void updateWishlistAlerts(malId, { alert_finished: val })}
          />
        </div>
      </div>
    </div>
  );
}
