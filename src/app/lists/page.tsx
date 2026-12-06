'use client';

import { useState, type FormEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ListPlus, Plus, X } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';

const STARTER_CHIPS = ['Comfort anime', 'Rewatch', 'Hidden gems', 'Weekend binge'];

export default function ListsPage() {
  const { lists, listItems, dataLoading, createList } = useLibrary();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const created = await createList({ name: name.trim(), description: description.trim() || undefined, tags });
    setCreating(false);
    if (created) {
      setName('');
      setDescription('');
      setTagsRaw('');
      setModalOpen(false);
    }
  };

  if (dataLoading && lists.length === 0) {
    return <AnimeRowSkeleton count={6} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#F2F2F7]">Custom Lists</h1>
          <p className="text-sm text-[#9A9AB0]">Organize anime into curated collections.</p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="accent-gradient inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New list
        </button>
      </div>

      {lists.length === 0 ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center rounded-2xl border border-dashed border-[#2A2A38] bg-[#14141C] p-8 text-center">
          <ListPlus className="mb-3 h-8 w-8 text-[#9A9AB0]" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-[#F2F2F7]">No custom lists yet</h2>
          <p className="mt-1 text-sm text-[#9A9AB0]">Create your first collection for comfort rewatches or seasonal picks.</p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="accent-gradient mt-4 min-h-11 rounded-xl px-5 text-sm font-semibold text-white cursor-pointer"
          >
            Create a list
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {lists.map((list) => {
            const items = listItems.filter((li) => li.list_id === list.id);
            const posters = items.slice(0, 4).map((i) => i.image_url);

            return (
              <Link
                key={list.id}
                href={`/lists/${list.id}`}
                className="group overflow-hidden rounded-2xl border border-[#2A2A38] bg-[#14141C] transition-colors hover:border-[#A78BFA]/60"
              >
                {/* 2x2 Poster Collage Cover */}
                <div className="grid h-44 grid-cols-2 grid-rows-2 gap-0.5 bg-[#1C1C27]">
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="relative h-full w-full overflow-hidden bg-[#1C1C27]">
                      {posters[idx] ? (
                        <Image
                          src={posters[idx]!}
                          alt=""
                          fill
                          sizes="200px"
                          className="object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="h-full w-full bg-[#1C1C27]/80" />
                      )}
                    </div>
                  ))}
                </div>

                <div className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="truncate font-heading text-base font-semibold text-[#F2F2F7] group-hover:text-[#A78BFA]">
                      {list.name}
                    </h2>
                    <span className="shrink-0 rounded-full bg-[#1C1C27] px-2.5 py-0.5 text-xs text-[#9A9AB0] tabular-nums">
                      {items.length}
                    </span>
                  </div>
                  {list.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {list.tags.map((t) => (
                        <span key={t} className="rounded-full border border-[#2A2A38] px-2 py-0.5 text-[11px] text-[#9A9AB0]">
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* New List Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Create custom list"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#2A2A38] bg-[#1C1C27] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-heading text-lg font-semibold text-[#F2F2F7]">New Custom List</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setModalOpen(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#9A9AB0] hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 flex flex-wrap gap-2">
              {STARTER_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setName(chip)}
                  className="min-h-9 rounded-full border border-[#2A2A38] bg-[#14141C] px-3 text-xs text-[#A78BFA] hover:border-[#A78BFA]/60 cursor-pointer"
                >
                  + {chip}
                </button>
              ))}
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="list-name" className="block text-xs font-medium text-[#9A9AB0]">
                  List name
                </label>
                <input
                  id="list-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Comfort anime"
                  className="h-11 w-full rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3.5 text-sm text-[#F2F2F7]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="list-desc" className="block text-xs font-medium text-[#9A9AB0]">
                  Description (optional)
                </label>
                <textarea
                  id="list-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What belongs in this list?"
                  className="w-full rounded-xl border border-[#2A2A38] bg-[#0B0B10] p-3 text-sm text-[#F2F2F7]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="list-tags" className="block text-xs font-medium text-[#9A9AB0]">
                  Tags (comma-separated)
                </label>
                <input
                  id="list-tags"
                  value={tagsRaw}
                  onChange={(e) => setTagsRaw(e.target.value)}
                  placeholder="cozy, slice-of-life"
                  className="h-11 w-full rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3.5 text-sm text-[#F2F2F7]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-11 rounded-xl border border-[#2A2A38] bg-[#14141C] px-4 text-sm text-[#9A9AB0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="accent-gradient min-h-11 rounded-xl px-5 text-sm font-semibold text-white cursor-pointer"
                >
                  {creating ? 'Creating...' : 'Create List'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
