'use client';

import { useState, type FormEvent } from 'react';
import { Bookmark, Check, ChevronDown, ListPlus, Plus } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AddToListMenu } from './AddToListMenu';
import { AlertToggle } from './AlertToggle';
import type { AnimeSnapshot } from '@/lib/actions';
import { cn } from '@/lib/utils';

interface AnimeDetailActionsProps {
  anilistId: number;
  snapshot: AnimeSnapshot;
}

export function AnimeDetailActions({ anilistId, snapshot }: AnimeDetailActionsProps) {
  const { wishlist, lists, listItems, toggleWishlist, updateWishlistAlerts, toggleListItem, createList } = useLibrary();
  const wish = wishlist.get(anilistId);

  const [listsOpen, setListsOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [creating, setCreating] = useState(false);

  const memberLists = lists.filter((l) => listItems.some((li) => li.list_id === l.id && li.anilist_id === anilistId));

  const handleCreateInline = async (e: FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    setCreating(true);
    const created = await createList({ name: newListName.trim() });
    setCreating(false);
    if (created) {
      setNewListName('');
      await toggleListItem(created.id, anilistId, snapshot);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <AddToListMenu anilistId={anilistId} variant="primary" />

        <button
          type="button"
          onClick={() => void toggleWishlist(anilistId, snapshot)}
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

        {/* Custom Lists Dropdown */}
        <div className="relative inline-block">
          <button
            type="button"
            aria-expanded={listsOpen}
            onClick={() => setListsOpen((o) => !o)}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors cursor-pointer',
              memberLists.length > 0
                ? 'border-[#A78BFA]/60 bg-[#7C3AED]/15 text-[#A78BFA]'
                : 'border-[#2A2A38] bg-[#1C1C27] text-[#F2F2F7] hover:border-[#A78BFA]/50',
            )}
          >
            <ListPlus className="h-4 w-4" aria-hidden="true" />
            <span>
              {memberLists.length > 0 ? `In ${memberLists.length} list${memberLists.length > 1 ? 's' : ''}` : 'Add to list'}
            </span>
            <ChevronDown className="h-4 w-4 opacity-80" aria-hidden="true" />
          </button>

          {listsOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setListsOpen(false)} />
              <div className="absolute left-0 z-40 mt-2 w-64 rounded-2xl border border-[#2A2A38] bg-[#1C1C27] p-2 shadow-2xl">
                <div className="max-h-48 space-y-1 overflow-y-auto">
                  {lists.length === 0 ? (
                    <p className="px-2 py-2 text-xs text-[#9A9AB0]">No lists yet. Create one below.</p>
                  ) : (
                    lists.map((l) => {
                      const inList = listItems.some((li) => li.list_id === l.id && li.anilist_id === anilistId);
                      return (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => void toggleListItem(l.id, anilistId, snapshot)}
                          className={cn(
                            'flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-left text-xs transition-colors cursor-pointer',
                            inList ? 'bg-[#7C3AED]/20 text-[#A78BFA]' : 'text-[#F2F2F7] hover:bg-white/5',
                          )}
                        >
                          <span className="truncate">{l.name}</span>
                          {inList && <Check className="h-4 w-4 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleCreateInline} className="mt-2 flex gap-1.5 border-t border-[#2A2A38] pt-2">
                  <input
                    type="text"
                    value={newListName}
                    onChange={(e) => setNewListName(e.target.value)}
                    placeholder="New list..."
                    aria-label="New custom list name"
                    className="h-10 min-w-0 flex-1 rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-2.5 text-xs text-[#F2F2F7]"
                  />
                  <button
                    type="submit"
                    disabled={creating}
                    aria-label="Create and add to list"
                    className="accent-gradient flex min-h-10 min-w-10 items-center justify-center rounded-xl text-white cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="space-y-2.5">
        <p className="text-xs font-semibold tracking-wider text-[#9A9AB0] uppercase">Release Alerts</p>
        <div className="grid gap-2.5 md:grid-cols-3">
          <AlertToggle
            label="New release"
            description="Notify when new episodes air"
            checked={wish?.alert_new_release ?? false}
            onChange={(val) => void updateWishlistAlerts(anilistId, { alert_new_release: val })}
          />
          <AlertToggle
            label="Next season announced"
            description="Notify on sequel announcements"
            checked={wish?.alert_next_season ?? false}
            onChange={(val) => void updateWishlistAlerts(anilistId, { alert_next_season: val })}
          />
          <AlertToggle
            label="Finished airing"
            description="Notify when full season completes"
            checked={wish?.alert_finished ?? false}
            onChange={(val) => void updateWishlistAlerts(anilistId, { alert_finished: val })}
          />
        </div>
      </div>
    </div>
  );
}
