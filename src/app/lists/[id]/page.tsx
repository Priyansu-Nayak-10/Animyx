'use client';

import { use, useEffect, useState, type FormEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowUp, Edit3, ListPlus, Trash2, X } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';

export default function ListDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { lists, listItems, dataLoading, updateList, deleteList, toggleListItem, reorderListItems } = useLibrary();

  const list = lists.find((l) => l.id === id);
  const items = listItems
    .filter((li) => li.list_id === id)
    .sort((a, b) => a.position - b.position);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!list) return;
    setName(list.name);
    setDescription(list.description ?? '');
    setTagsRaw((list.tags ?? []).join(', '));
  }, [list]);

  if (dataLoading && !list) {
    return <AnimeRowSkeleton count={6} />;
  }

  if (!list) {
    return (
      <div className="space-y-4">
        <Link href="/lists" className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted hover:text-text">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Custom Lists
        </Link>
        <ErrorState
          title="List not found"
          message="This collection may have been deleted or you don't have access to it."
          onRetry={() => router.push('/lists')}
          retryLabel="Go to Lists"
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
      <Link href="/lists" className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-[#9A9AB0] hover:text-[#F2F2F7]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Custom Lists
      </Link>

      {/* Header */}
      <div className="rounded-2xl border border-[#2A2A38] bg-[#14141C] p-6">
        {editing ? (
          <form onSubmit={handleSaveHeader} className="space-y-3">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label="List name"
              className="h-11 w-full rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3.5 text-base font-semibold text-[#F2F2F7]"
            />
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-label="List description"
              placeholder="Description..."
              className="w-full rounded-xl border border-[#2A2A38] bg-[#0B0B10] p-3 text-sm text-[#F2F2F7]"
            />
            <input
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              aria-label="List tags"
              placeholder="Tags (comma-separated)"
              className="h-11 w-full rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3.5 text-xs text-[#F2F2F7]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-11 rounded-xl border border-[#2A2A38] px-4 text-xs text-[#9A9AB0] cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" className="accent-gradient min-h-11 rounded-xl px-5 text-xs font-semibold text-white cursor-pointer">
                Save Changes
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-bold text-text">{list.name}</h1>
                <span className="rounded-full border border-border bg-elevated px-2.5 py-0.5 text-xs text-muted tabular-nums">
                  {items.length} {items.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              {list.description && <p className="text-sm text-muted">{list.description}</p>}
              {list.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {list.tags.map((t) => (
                    <span key={t} className="rounded-full border border-[#2A2A38] bg-[#1C1C27] px-2.5 py-0.5 text-xs text-[#A78BFA]">
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#2A2A38] bg-[#1C1C27] px-3.5 text-xs font-medium text-[#F2F2F7] cursor-pointer"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#F87171]/35 bg-[#F87171]/10 px-3.5 text-xs font-medium text-[#F87171] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete
              </button>
            </div>
          </div>
        )}
      </div>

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
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {items.map((item, idx) => {
            const title = item.title || `Anime #${item.anilist_id}`;
            return (
              <div key={item.anilist_id} className="flex flex-col overflow-hidden rounded-[18px] border border-border bg-surface">
                <Link href={`/anime/${item.anilist_id}`} className="relative aspect-[2/3] w-full bg-[#1C1C27]">
                  {item.image_url && (
                    <Image src={item.image_url} alt={title} fill sizes="200px" className="object-cover" />
                  )}
                </Link>
                <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                  <Link href={`/anime/${item.anilist_id}`} className="line-clamp-2 text-xs font-semibold text-[#F2F2F7] hover:text-[#A78BFA]">
                    {title}
                  </Link>
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        aria-label={`Move ${title} up`}
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#2A2A38] bg-[#1C1C27] text-[#F2F2F7] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${title} down`}
                        disabled={idx === items.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#2A2A38] bg-[#1C1C27] text-[#F2F2F7] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${title} from list`}
                      onClick={() => void toggleListItem(list.id, item.anilist_id)}
                      className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#2A2A38] bg-[#1C1C27] text-[#F87171] hover:bg-[#F87171]/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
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
          <div className="w-full max-w-sm rounded-2xl border border-[#2A2A38] bg-[#1C1C27] p-6 shadow-2xl">
            <div className="mb-3 flex items-start justify-between">
              <h2 className="font-heading text-lg font-semibold text-[#F2F2F7]">Delete list?</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setConfirmDelete(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#9A9AB0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-[#9A9AB0]">
              Delete <span className="font-medium text-[#F2F2F7]">{list.name}</span>? This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-11 rounded-xl border border-[#2A2A38] bg-[#14141C] px-4 text-sm text-[#9A9AB0] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await deleteList(list.id);
                  if (ok) router.push('/lists');
                }}
                className="min-h-11 rounded-xl bg-[#F87171] px-4 text-sm font-semibold text-[#0B0B10] cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
