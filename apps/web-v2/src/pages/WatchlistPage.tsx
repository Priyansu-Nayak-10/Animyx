import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, ListPlus, Plus, Star } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Modal, Skeleton, Tabs, useToast } from '../components/ui';
import { useLibrary } from '../hooks/useLibrary';
import type { AnimeStatus } from '../types/anime';

export function WatchlistPage({ defaultStatus = 'all' }: { defaultStatus?: 'all' | 'completed' }) {
  const { items, isLoading, lists, listItems, upsertAnime, createList } = useLibrary();
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState<string>(defaultStatus === 'completed' ? 'completed' : 'all');
  const [selectedListId, setSelectedListId] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [newListOpen, setNewListOpen] = useState(false);
  const [newListName, setNewListName] = useState('');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      for (const t of item.tags ?? []) set.add(t);
    }
    return Array.from(set).sort();
  }, [items]);

  const listMemberSet = useMemo(() => {
    if (selectedListId === 'all') return null;
    return new Set(listItems.filter((li) => li.list_id === selectedListId).map((li) => li.mal_id));
  }, [listItems, selectedListId]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (listMemberSet && !listMemberSet.has(item.mal_id)) return false;
      if (selectedTag !== 'all' && !(item.tags ?? []).includes(selectedTag)) return false;
      return true;
    });
  }, [items, statusFilter, listMemberSet, selectedTag]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{defaultStatus === 'completed' ? 'Completed' : 'Your Watchlist'}</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {filtered.length} anime {statusFilter !== 'all' ? `in ${statusFilter}` : 'tracked'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" leftIcon={<ListPlus className="h-3.5 w-3.5" />} onClick={() => setNewListOpen(true)}>
            New List
          </Button>
          {defaultStatus !== 'completed' && (
            <Tabs
              value={statusFilter}
              onChange={setStatusFilter}
              items={[
                { id: 'all', label: 'All' },
                { id: 'watching', label: 'Watching' },
                { id: 'plan', label: 'Plan' },
                { id: 'completed', label: 'Completed' },
                { id: 'dropped', label: 'Dropped' },
              ]}
            />
          )}
        </div>
      </div>

      {/* Custom Lists & Tag Filters */}
      {(lists.length > 0 || allTags.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {lists.length > 0 && (
            <select
              aria-label="Filter by custom list"
              value={selectedListId}
              onChange={(e) => setSelectedListId(e.target.value)}
              className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-white"
            >
              <option value="all">All Custom Lists</option>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          )}
          {allTags.length > 0 && (
            <select
              aria-label="Filter by tag"
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value)}
              className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-white"
            >
              <option value="all">All Tags</option>
              {allTags.map((t) => (
                <option key={t} value={t}>
                  #{t}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="h-8 w-8" />}
          title="No anime here yet"
          description="Discover anime or adjust your filters to see entries."
          action={
            <Link to="/discover">
              <Button size="sm">Discover Anime</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <Card key={item.mal_id} className="flex items-center gap-3 p-3">
              <Link to={`/anime/${item.mal_id}`} className="h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-white/5">
                {item.image && <img src={item.image} alt="" className="h-full w-full object-cover" />}
              </Link>
              <div className="min-w-0 flex-1 space-y-1.5">
                <Link to={`/anime/${item.mal_id}`} className="block truncate text-xs font-semibold hover:text-[var(--brand-accent)]">
                  {item.title || `Anime #${item.mal_id}`}
                </Link>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                  <Badge tone={item.status === 'watching' ? 'watching' : item.status === 'completed' ? 'completed' : item.status === 'dropped' ? 'dropped' : 'plan'} className="capitalize">
                    {item.status}
                  </Badge>
                  <span>
                    Ep {item.next_episode}/{item.total_episodes || '?'}
                  </span>
                  {item.user_rating && (
                    <span className="inline-flex items-center gap-0.5 text-amber-300">
                      <Star className="h-3 w-3 fill-amber-300" />
                      {item.user_rating}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const nextEp = item.next_episode + 1;
                    const nextStatus: AnimeStatus =
                      item.total_episodes > 0 && nextEp >= item.total_episodes ? 'completed' : item.status;
                    upsertAnime.mutate({
                      mal_id: item.mal_id,
                      title: item.title || `Anime #${item.mal_id}`,
                      image: item.image || undefined,
                      status: nextStatus,
                      next_episode: nextEp,
                      total_episodes: item.total_episodes,
                    });
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={newListOpen} onClose={() => setNewListOpen(false)} title="Create Custom List">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newListName.trim()) return;
            createList.mutate(
              { name: newListName.trim() },
              {
                onSuccess: () => {
                  showToast('List created', 'success');
                  setNewListName('');
                  setNewListOpen(false);
                },
              },
            );
          }}
          className="space-y-4"
        >
          <input
            autoFocus
            type="text"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="e.g. Weekend Binge, All-Time Favorites"
            className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-white"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setNewListOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={createList.isPending}>
              Create
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
