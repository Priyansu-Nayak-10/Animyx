'use client';

import { use, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowUp, Edit3, ListPlus, Trash2, X } from 'lucide-react';
import type { Anime, AnimeStatus } from '@/lib/anilist/types';
import { getBatchedAnimeCardsAction } from '@/lib/actions/library';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import {
  Button,
  Card,
  IconButton,
  Input,
  Textarea,
} from '@/components/ui/primitives';

export default function LibraryListDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const {
    user,
    authLoading,
    lists,
    listItems,
    dataLoading,
    updateList,
    deleteList,
    toggleListItem,
    reorderListItems,
  } = useLibrary();

  const list = lists.find((l) => l.id === id);
  const items = listItems
    .filter((li) => li.list_id === id)
    .sort((a, b) => a.position - b.position);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [enrichedMap, setEnrichedMap] = useState<Record<number, Anime>>({});

  const itemIdsKey = items.map((i) => i.anilist_id).join(',');

  useEffect(() => {
    if (!itemIdsKey) return;
    let cancelled = false;
    const ids = itemIdsKey.split(',').map(Number).filter(Boolean);
    void getBatchedAnimeCardsAction(ids).then((map) => {
      if (!cancelled) setEnrichedMap(map);
    });
    return () => {
      cancelled = true;
    };
  }, [itemIdsKey]);

  if ((authLoading || dataLoading) && !list) {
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
          actionHref={`/login?next=/library/lists/${id}`}
          secondaryActionLabel="Create account"
          secondaryActionHref="/signup"
        />
      </div>
    );
  }

  if (!list) {
    return (
      <div className="space-y-4">
        <Link
          href="/library?tab=lists"
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted hover:text-text"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to My Lists
        </Link>
        <ErrorState
          title="List not found"
          message="This collection may have been deleted or you don't have access to it."
          onRetry={() => router.push('/library?tab=lists')}
          retryLabel="Go to My Lists"
        />
      </div>
    );
  }

  const handleSaveHeader = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    await updateList(list.id, { name: name.trim(), description: description.trim() || null, tags });
    setEditing(false);
  };

  const moveItem = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    void reorderListItems(
      list.id,
      next.map((i) => i.anilist_id),
    );
  };

  return (
    <div className="space-y-6">
      <Link
        href="/library?tab=lists"
        className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted hover:text-text"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to My Lists
      </Link>

      {/* Header */}
      <Card className="p-6">
        {editing ? (
          <form onSubmit={handleSaveHeader} className="space-y-3">
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label="List name"
              className="text-base font-semibold"
            />
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              aria-label="List description"
            />
            <Input
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="Tags (comma-separated)"
              aria-label="List tags"
            />
            <div className="flex gap-2">
              <Button type="submit" className="text-xs">
                Save changes
              </Button>
              <Button variant="ghost" onClick={() => setEditing(false)} className="text-xs">
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="font-heading text-2xl font-bold text-text">{list.name}</h1>
              {list.description && <p className="text-sm text-muted">{list.description}</p>}
              {list.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {list.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setName(list.name);
                  setDescription(list.description ?? '');
                  setTagsRaw(list.tags.join(', '));
                  setEditing(true);
                }}
                className="text-xs"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                Edit
              </Button>
              <Button variant="danger" onClick={() => setConfirmDelete(true)} className="text-xs">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Poster Grid */}
      {items.length === 0 ? (
        <EmptyState
          icon={ListPlus}
          title="No anime in this list yet"
          message="Add titles from Discover or any anime detail page."
          actionLabel="Browse Discover"
          actionHref="/discover"
        />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((item, idx) => {
            const title = item.title || `Anime #${item.anilist_id}`;
            const enriched = enrichedMap[item.anilist_id];
            const anime: Anime = enriched ?? {
              id: item.anilist_id,
              malId: item.mal_id ?? null,
              title,
              titleRomaji: title,
              image: item.image_url || '',
              banner: null,
              synopsis: item.synopsis ?? '',
              score: item.score ?? null,
              format: item.format ?? null,
              episodes: item.episodes_total ?? null,
              duration: null,
              status: (item.airing_status as AnimeStatus | null) || 'Finished',
              rawStatus: null,
              season: null,
              year: item.year ?? null,
              genres: [],
              studios: [],
              nextEpisode: null,
            };

            return (
              <AnimeCard
                key={item.anilist_id}
                anime={anime}
                index={idx}
                compact
                footerSlot={
                  <div className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
                    <div className="flex gap-1">
                      <IconButton
                        aria-label={`Move ${title} up`}
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        className="h-8 w-8 text-text"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </IconButton>
                      <IconButton
                        aria-label={`Move ${title} down`}
                        disabled={idx === items.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        className="h-8 w-8 text-text"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                    <IconButton
                      variant="danger"
                      aria-label={`Remove ${title} from list`}
                      onClick={() => void toggleListItem(list.id, item.anilist_id)}
                      className="h-8 w-8"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                }
              />
            );
          })}
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete list"
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-elevated p-6 shadow-2xl">
            <div className="mb-3 flex items-start justify-between">
              <h2 className="font-heading text-lg font-semibold text-text">Delete list?</h2>
              <IconButton variant="subtle" aria-label="Close" onClick={() => setConfirmDelete(false)}>
                <X className="h-4 w-4" />
              </IconButton>
            </div>
            <p className="text-sm text-muted">
              Delete <span className="font-medium text-text">{list.name}</span>? This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
              <Button
                variant="danger-solid"
                onClick={async () => {
                  const ok = await deleteList(list.id);
                  if (ok) router.push('/library?tab=lists');
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
