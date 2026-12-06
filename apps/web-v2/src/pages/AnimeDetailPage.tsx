import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ListPlus, Minus, Play, Plus, Star, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Skeleton, useToast } from '../components/ui';
import { useLibrary } from '../hooks/useLibrary';
import { useUserAccount } from '../hooks/useUserAccount';
import { animeApi, getAnimePoster, getAnimeTitle } from '../lib/api';
import type { AnimeStatus } from '../types/anime';

export function AnimeDetailPage() {
  const { id } = useParams();
  const malId = Number(id || 0);
  const { items: library, lists, listItems, upsertAnime, removeAnime, toggleListItem } = useLibrary();
  const { settings } = useUserAccount();
  const { showToast } = useToast();

  const [tagInput, setTagInput] = useState('');
  const [trailerOpen, setTrailerOpen] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['anime-detail', malId],
    enabled: malId > 0,
    queryFn: () => animeApi.getDetail(malId),
  });

  const anime = detailQuery.data?.data;
  const entry = library.find((i) => i.mal_id === malId);
  const titleLang = settings?.title_lang || 'english';
  const dataSaver = Boolean(settings?.data_saver);
  const autoplayVideos = Boolean(settings?.autoplay);

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!anime) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-[var(--text-secondary)]">Anime not found.</p>
      </Card>
    );
  }

  const title = getAnimeTitle(anime, titleLang);
  const poster = getAnimePoster(anime, dataSaver);
  const ytId = anime.trailer?.youtube_id;
  const shouldShowTrailer = Boolean(ytId && (autoplayVideos || trailerOpen));

  const saveUpdate = (patch: Partial<{ status: AnimeStatus; next_episode: number; user_rating: number | null; tags: string[] }>) => {
    upsertAnime.mutate(
      {
        mal_id: malId,
        title,
        image: poster,
        status: patch.status ?? entry?.status ?? (settings?.default_status || 'plan'),
        next_episode: patch.next_episode ?? entry?.next_episode ?? 0,
        total_episodes: anime.episodes || entry?.total_episodes || 0,
        is_airing: Boolean(anime.airing),
        user_rating: patch.user_rating !== undefined ? patch.user_rating : (entry?.user_rating ?? null),
        tags: patch.tags ?? entry?.tags ?? [],
      },
      { onSuccess: () => showToast('Library updated', 'success') },
    );
  };

  return (
    <div className="space-y-6">
      <Card className="grid gap-6 md:grid-cols-[220px_1fr]">
        <div className="aspect-[3/4] overflow-hidden rounded-xl bg-[var(--bg-elevated)]">
          {poster && <img src={poster} alt={title} className="h-full w-full object-cover" />}
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {anime.type && <Badge tone="brand">{anime.type}</Badge>}
            {anime.status && <Badge>{anime.status}</Badge>}
            {anime.score && (
              <Badge tone="warning">
                <Star className="h-3 w-3 fill-amber-300" />
                {anime.score.toFixed(1)}
              </Badge>
            )}
            {anime.nextAiring && (
              <Badge tone="watching">
                <CalendarClock className="h-3 w-3" />
                Ep {anime.nextAiring.episode} • {new Date(anime.nextAiring.airing_at).toLocaleString()}
              </Badge>
            )}
          </div>

          <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>

          <div className="flex flex-wrap gap-1.5">
            {(anime.genres ?? []).map((g) => (
              <Badge key={g.mal_id} tone="default">
                {g.name}
              </Badge>
            ))}
          </div>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
            {anime.synopsis || 'No synopsis available.'}
          </p>

          {/* Library Controls */}
          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] pt-4">
            <select
              aria-label="Watch status"
              value={entry?.status ?? ''}
              onChange={(e) => {
                if (e.target.value) saveUpdate({ status: e.target.value as AnimeStatus });
              }}
              className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-white"
            >
              <option value="" disabled>
                Add to Library...
              </option>
              <option value="watching">Watching</option>
              <option value="plan">Plan to Watch</option>
              <option value="completed">Completed</option>
              <option value="dropped">Dropped</option>
            </select>

            {entry && (
              <>
                <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1">
                  <button
                    type="button"
                    aria-label="Decrease episode"
                    onClick={() => saveUpdate({ next_episode: Math.max(0, entry.next_episode - 1) })}
                    className="rounded p-1 hover:bg-white/10 cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-2 text-xs font-semibold tabular-nums">
                    Ep {entry.next_episode} {anime.episodes ? `/ ${anime.episodes}` : ''}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase episode"
                    onClick={() => saveUpdate({ next_episode: entry.next_episode + 1 })}
                    className="rounded p-1 hover:bg-white/10 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <select
                  aria-label="Your rating"
                  value={entry.user_rating ?? ''}
                  onChange={(e) => saveUpdate({ user_rating: e.target.value ? Number(e.target.value) : null })}
                  className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-white"
                >
                  <option value="">Rate (1–10)</option>
                  {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      ★ {n}
                    </option>
                  ))}
                </select>

                <Button
                  size="sm"
                  variant="danger"
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => removeAnime.mutate(malId, { onSuccess: () => showToast('Removed from library', 'info') })}
                >
                  Remove
                </Button>
              </>
            )}
          </div>

          {/* Custom Lists & Tags */}
          {entry && (
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Tags:</span>
                {(entry.tags ?? []).map((t) => (
                  <Badge key={t} tone="brand" className="gap-1.5">
                    {t}
                    <button
                      type="button"
                      onClick={() => saveUpdate({ tags: entry.tags.filter((x) => x !== t) })}
                      className="hover:text-white cursor-pointer"
                    >
                      ×
                    </button>
                  </Badge>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = tagInput.trim();
                    if (!clean || entry.tags.includes(clean)) return;
                    saveUpdate({ tags: [...entry.tags, clean] });
                    setTagInput('');
                  }}
                  className="inline-flex gap-1.5"
                >
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    placeholder="Add tag..."
                    className="h-7 w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs text-white"
                  />
                  <Button type="submit" size="sm" variant="secondary">
                    Add
                  </Button>
                </form>
              </div>

              {lists.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)]">
                    <ListPlus className="h-3.5 w-3.5" /> Lists:
                  </span>
                  {lists.map((l) => {
                    const inList = listItems.some((li) => li.list_id === l.id && li.mal_id === malId);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => toggleListItem.mutate({ listId: l.id, malId, inList })}
                        className={`rounded-lg border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                          inList
                            ? 'border-[var(--border-active)] bg-[var(--brand-primary)]/20 text-white'
                            : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-white'
                        }`}
                      >
                        {l.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Trailer Section (wired to Autoplay Videos & Data Saver) */}
      {ytId && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Trailer</h2>
            {!shouldShowTrailer && (
              <Button size="sm" leftIcon={<Play className="h-3.5 w-3.5" />} onClick={() => setTrailerOpen(true)}>
                Play Trailer
              </Button>
            )}
          </div>
          {shouldShowTrailer ? (
            <div className="aspect-video overflow-hidden rounded-xl bg-black">
              <iframe
                title={`${title} trailer`}
                src={`https://www.youtube-nocookie.com/embed/${ytId}?${autoplayVideos ? 'autoplay=1&mute=1' : 'autoplay=0'}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Autoplay is off{dataSaver ? ' (Data Saver enabled)' : ''}. Click Play Trailer to load video.
            </p>
          )}
        </Card>
      )}

      {/* Relations / Sequels */}
      {(anime.relations ?? []).length > 0 && (
        <Card className="space-y-3">
          <h2 className="text-base font-bold">Related Anime</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {anime.relations!.slice(0, 6).map((rel) =>
              rel.entry
                .filter((e) => e.type === 'anime')
                .map((entryItem) => (
                  <Link
                    key={`${rel.relation}-${entryItem.mal_id}`}
                    to={`/anime/${entryItem.mal_id}`}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 text-xs hover:border-[var(--border-active)]"
                  >
                    <span className="font-medium text-white">{entryItem.name}</span>
                    <Badge>{rel.relation}</Badge>
                  </Link>
                )),
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
