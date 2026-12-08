'use client';

import { useState, type FormEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ListPlus, Plus, X } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  Button,
  IconButton,
  Input,
  Label,
  Pill,
  Textarea,
} from '@/components/ui/primitives';

const STARTER_CHIPS = ['Comfort anime', 'Rewatch', 'Hidden gems', 'Weekend binge'];

export default function ListsPage() {
  const { user, authLoading, lists, listItems, dataLoading, createList } = useLibrary();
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

  if ((authLoading || dataLoading) && lists.length === 0) {
    return <AnimeRowSkeleton count={6} />;
  }

  if (!user) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Custom Lists</h1>
          <p className="text-sm text-muted">Organize anime into curated collections.</p>
        </div>
        <EmptyState
          icon={ListPlus}
          title="Sign in to see your lists"
          message="Create custom collections for comfort rewatches or seasonal picks."
          actionLabel="Sign in"
          actionHref="/login?next=/lists"
          secondaryActionLabel="Create account"
          secondaryActionHref="/signup"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Custom Lists</h1>
          <p className="text-sm text-muted">Organize anime into curated collections.</p>
        </div>

        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New list
        </Button>
      </div>

      {lists.length === 0 ? (
        <EmptyState
          icon={ListPlus}
          title="No custom lists yet"
          message="Create your first collection for comfort rewatches or seasonal picks."
          actionLabel="Create a list"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {lists.map((list) => {
            const items = listItems.filter((li) => li.list_id === list.id);
            const posters = items.slice(0, 4).map((i) => i.image_url);

            return (
              <Link
                key={list.id}
                href={`/lists/${list.id}`}
                className="group overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-accent/60"
              >
                {/* 2x2 Poster Collage Cover */}
                <div className="grid h-44 grid-cols-2 grid-rows-2 gap-0.5 bg-elevated">
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="relative h-full w-full overflow-hidden bg-elevated">
                      {posters[idx] ? (
                        <Image
                          src={posters[idx]!}
                          alt=""
                          fill
                          sizes="200px"
                          className="object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="h-full w-full bg-elevated/80" />
                      )}
                    </div>
                  ))}
                </div>

                <div className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="truncate font-heading text-base font-semibold text-text group-hover:text-accent">
                      {list.name}
                    </h2>
                    <span className="shrink-0 rounded-full bg-elevated px-2.5 py-0.5 text-xs text-muted tabular-nums">
                      {items.length}
                    </span>
                  </div>
                  {list.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {list.tags.map((t) => (
                        <span key={t} className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted">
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
          <div className="w-full max-w-md rounded-2xl border border-border bg-elevated p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-heading text-lg font-semibold text-text">New Custom List</h2>
              <IconButton variant="subtle" aria-label="Close" onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4" />
              </IconButton>
            </div>

            <div className="mb-4 flex flex-wrap gap-2">
              {STARTER_CHIPS.map((chip) => (
                <Pill key={chip} onClick={() => setName(chip)} className="text-accent">
                  + {chip}
                </Pill>
              ))}
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="list-name">List name</Label>
                <Input
                  id="list-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Comfort anime"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="list-desc">Description (optional)</Label>
                <Textarea
                  id="list-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What belongs in this list?"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="list-tags">Tags (comma-separated)</Label>
                <Input
                  id="list-tags"
                  value={tagsRaw}
                  onChange={(e) => setTagsRaw(e.target.value)}
                  placeholder="cozy, slice-of-life"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="ghost" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? 'Creating...' : 'Create List'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
