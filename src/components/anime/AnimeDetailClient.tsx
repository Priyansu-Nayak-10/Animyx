'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Award,
  Bookmark,
  Check,
  Clock,
  Minus,
  Plus,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import type { AnimeDetail, AnimeRelation } from '@/lib/anilist/types';
import type { AnimeSnapshot } from '@/lib/actions/snapshot';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { LIBRARY_STATUSES, type LibraryStatus } from '@/components/ui/StatusBadge';
import { WatchLinks } from '@/components/anime/WatchLinks';
import { cn, getAnimeTitle, getPosterUrl } from '@/lib/utils';

type DetailTab = 'overview' | 'characters' | 'relations' | 'recommended';

function formatRelationLabel(relType: string): string {
  return relType
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function formatCountdown(airingAt: number, nowSec: number): string {
  const diff = Math.max(0, airingAt - nowSec);
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

export function AnimeDetailClient({ anime }: { anime: AnimeDetail }) {
  const {
    entries,
    wishlist,
    profileTimezone,
    updateLibraryEntry,
    removeLibraryEntry,
    toggleWishlist,
  } = useLibrary();

  const [tab, setTab] = useState<DetailTab>('overview');
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    if (!anime.nextEpisode) return;
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 30000);
    return () => window.clearInterval(id);
  }, [anime.nextEpisode]);

  const title = getAnimeTitle(anime);
  const poster = getPosterUrl(anime);
  const banner = anime.banner || poster;
  const entry = entries.get(anime.id);
  const inWishlist = wishlist.has(anime.id);

  const snapshot: Partial<AnimeSnapshot> = {
    mal_id: anime.malId ?? null,
    title,
    image_url: poster || null,
    format: anime.format ?? null,
    episodes_total: anime.episodes ?? null,
    duration_minutes: anime.duration ?? null,
    score: anime.score ?? null,
    genres: anime.genres ?? [],
    airing_status: anime.status ?? null,
  };

  const userTz = useMemo(() => {
    if (profileTimezone) return profileTimezone;
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }, [profileTimezone]);

  const nextEpDateText = useMemo(() => {
    if (!anime.nextEpisode) return null;
    try {
      return new Intl.DateTimeFormat(undefined, {
        timeZone: userTz,
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(anime.nextEpisode.airingAt * 1000));
    } catch {
      return null;
    }
  }, [anime.nextEpisode, userTz]);

  const topRank =
    anime.rankings.find((r) => r.type === 'RATED' && r.allTime) ?? anime.rankings[0];

  const infoRows = [
    { label: 'Studio', value: anime.studios.join(', ') || 'Unknown' },
    { label: 'Format', value: anime.format || 'Unknown' },
    { label: 'Status', value: anime.status },
    {
      label: 'Season',
      value:
        anime.season && anime.year
          ? `${anime.season} ${anime.year}`
          : anime.year
            ? String(anime.year)
            : 'TBA',
    },
    { label: 'Episodes', value: anime.episodes ? String(anime.episodes) : 'Unknown' },
    { label: 'Duration', value: anime.duration ? `${anime.duration} min` : 'Unknown' },
  ];

  const streamingLinks = anime.externalLinks
    .filter((l) => l.type === 'STREAMING')
    .map((l) => ({ name: l.site, url: l.url }));

  const groupedRelations = useMemo(() => {
    const map = new Map<string, AnimeRelation[]>();
    for (const rel of anime.relations) {
      const key = formatRelationLabel(rel.relationType);
      const list = map.get(key) ?? [];
      list.push(rel);
      map.set(key, list);
    }
    return map;
  }, [anime.relations]);

  const totalEps = anime.episodes ?? 0;
  const progress = entry?.progress ?? 0;
  const pct = totalEps > 0 ? Math.min(100, Math.round((progress / totalEps) * 100)) : 0;

  return (
    <div className="space-y-8">
      {/* Banner Header */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-surface">
        {banner && (
          <div className="relative h-52 w-full md:h-64">
            <Image
              src={banner}
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover opacity-35 blur-[2px]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/50 to-transparent" />
          </div>
        )}

        <div className="relative z-10 -mt-20 grid gap-6 px-6 pb-8 md:grid-cols-[200px_1fr] md:px-8">
          <div className="relative aspect-[2/3] w-40 overflow-hidden rounded-[18px] border border-border bg-elevated shadow-2xl md:w-full">
            {poster && (
              <Image src={poster} alt={title} fill priority sizes="200px" className="object-cover" />
            )}
          </div>

          <div className="space-y-4 pt-2 md:pt-14">
            <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
              {anime.score && (
                <span className="inline-flex items-center gap-1 rounded-full bg-elevated px-3 py-1 font-semibold text-text">
                  <Star className="h-3.5 w-3.5 fill-status-plan text-status-plan" aria-hidden="true" />
                  {anime.score.toFixed(1)}
                </span>
              )}
              {topRank && (
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-bg/70 px-3 py-1 text-muted">
                  <Award className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Rank #{topRank.rank}
                </span>
              )}
              {anime.popularity && (
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-bg/70 px-3 py-1 text-muted">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  {anime.popularity.toLocaleString()} fans
                </span>
              )}
            </div>

            <h1 className="font-heading text-2xl font-bold text-text sm:text-3xl">{title}</h1>

            <p className="text-xs text-muted">
              {[anime.format, anime.episodes ? `${anime.episodes} episodes` : null, anime.status]
                .filter(Boolean)
                .join(' • ')}
            </p>

            <div className="flex flex-wrap gap-2">
              {anime.genres.map((g) => (
                <Link
                  key={g}
                  href={`/discover?genres=${encodeURIComponent(g)}`}
                  className="rounded-full border border-border bg-elevated px-3 py-1 text-xs text-muted transition-colors hover:border-accent/60 hover:text-text"
                >
                  {g}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-column Detail Body: Left Tabs + Right 300px Sidebar */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Left Column */}
        <div className="min-w-0 flex-1 space-y-6">
          {/* Tabs */}
          <div role="tablist" aria-label="Anime detail sections" className="flex gap-2 overflow-x-auto pb-1">
            {(
              [
                { key: 'overview', label: 'Overview' },
                { key: 'characters', label: `Characters (${anime.characters.length})` },
                { key: 'relations', label: `Relations (${anime.relations.length})` },
                { key: 'recommended', label: `Recommended (${anime.recommendations.length})` },
              ] as const
            ).map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setTab(t.key)}
                  className={cn(
                    'min-h-11 shrink-0 rounded-xl border px-4 text-xs font-semibold transition-colors cursor-pointer',
                    active
                      ? 'accent-gradient border-transparent text-white shadow-sm'
                      : 'border-border bg-surface text-muted hover:text-text',
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {tab === 'overview' && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-border bg-surface p-6 space-y-3">
                <h2 className="font-heading text-lg font-semibold text-text">Synopsis</h2>
                <p className="text-sm leading-relaxed text-muted whitespace-pre-line">
                  {anime.synopsis || 'No synopsis available.'}
                </p>
              </section>

              <div className="grid gap-6 md:grid-cols-2">
                <section className="rounded-2xl border border-border bg-surface p-6 space-y-4">
                  <h2 className="font-heading text-lg font-semibold text-text">Where to Watch</h2>
                  <WatchLinks links={streamingLinks} />
                </section>

                <section className="rounded-2xl border border-border bg-surface p-6 space-y-3">
                  <h2 className="font-heading text-lg font-semibold text-text">Information</h2>
                  <dl className="space-y-2.5 text-xs">
                    {infoRows.map((row) => (
                      <div
                        key={row.label}
                        className="flex justify-between gap-4 border-b border-border/60 pb-2 last:border-0"
                      >
                        <dt className="text-muted">{row.label}</dt>
                        <dd className="text-right font-medium text-text">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              </div>

              {anime.trailer?.site === 'youtube' && anime.trailer.id && (
                <section className="rounded-2xl border border-border bg-surface p-6 space-y-4">
                  <h2 className="font-heading text-lg font-semibold text-text">Trailer</h2>
                  <div className="aspect-video overflow-hidden rounded-2xl border border-border bg-black">
                    <iframe
                      title={`${title} trailer`}
                      src={`https://www.youtube-nocookie.com/embed/${anime.trailer.id}`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="h-full w-full border-0"
                    />
                  </div>
                </section>
              )}

              {anime.characters.length > 0 && (
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-heading text-lg font-semibold text-text">Characters</h2>
                    <button
                      type="button"
                      onClick={() => setTab('characters')}
                      className="text-xs font-medium text-accent hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {anime.characters.slice(0, 4).map((c) => (
                      <div
                        key={c.id}
                        className="overflow-hidden rounded-2xl border border-border bg-surface"
                      >
                        <div className="relative aspect-[2/3] w-full bg-elevated">
                          {c.image && (
                            <Image
                              src={c.image}
                              alt={c.name}
                              fill
                              sizes="(max-width: 768px) 50vw, 16vw"
                              className="object-cover"
                            />
                          )}
                        </div>
                        <div className="p-2.5">
                          <p className="truncate text-xs font-semibold text-text">{c.name}</p>
                          <p className="text-[11px] text-muted">{c.role}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {tab === 'characters' && (
            <section className="space-y-4">
              {anime.characters.length === 0 ? (
                <div className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-muted">
                  No character data available.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {anime.characters.map((c) => (
                    <div
                      key={c.id}
                      className="overflow-hidden rounded-2xl border border-border bg-surface"
                    >
                      <div className="relative aspect-[2/3] w-full bg-elevated">
                        {c.image && (
                          <Image
                            src={c.image}
                            alt={c.name}
                            fill
                            sizes="(max-width: 768px) 50vw, 18vw"
                            className="object-cover"
                          />
                        )}
                      </div>
                      <div className="p-2.5">
                        <p className="truncate text-xs font-semibold text-text">{c.name}</p>
                        <p className="text-[11px] text-muted">{c.role}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'relations' && (
            <section className="space-y-4">
              {groupedRelations.size === 0 ? (
                <div className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-muted">
                  No related anime listed.
                </div>
              ) : (
                Array.from(groupedRelations.entries()).map(([relationLabel, items]) => (
                  <div key={relationLabel} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                      {relationLabel}
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {items.map((rel) => (
                        <Link
                          key={`${relationLabel}-${rel.id}`}
                          href={`/anime/${rel.id}`}
                          className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-xs transition-colors hover:border-accent/50"
                        >
                          <span className="truncate font-medium text-text">{rel.title}</span>
                          <span className="shrink-0 rounded-full bg-elevated px-2.5 py-0.5 text-[11px] text-accent">
                            {rel.format || relationLabel}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {tab === 'recommended' && (
            <section className="space-y-4">
              {anime.recommendations.length === 0 ? (
                <div className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-muted">
                  No recommendations available yet.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                  {anime.recommendations.map((rec) => (
                    <Link key={rec.id} href={`/anime/${rec.id}`} className="group space-y-2">
                      <div className="relative aspect-[2/3] overflow-hidden rounded-[18px] border border-border bg-surface transition-all group-hover:border-accent/60">
                        {rec.image && (
                          <Image
                            src={rec.image}
                            alt={rec.title}
                            fill
                            sizes="(max-width: 768px) 50vw, 20vw"
                            className="object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        )}
                      </div>
                      <p className="line-clamp-2 text-xs font-medium text-text group-hover:text-accent">
                        {rec.title}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Column (300px) */}
        <aside className="w-full shrink-0 space-y-4 lg:w-[300px]">
          {/* Next Episode Countdown Card */}
          {anime.nextEpisode && (
            <div className="rounded-2xl border border-accent/40 bg-surface p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>Next episode</span>
              </div>
              <p className="font-heading text-lg font-bold text-text tabular-nums">
                Episode {anime.nextEpisode.episode} in{' '}
                {formatCountdown(anime.nextEpisode.airingAt, nowSec)}
              </p>
              {nextEpDateText && (
                <p className="text-xs text-muted">
                  {nextEpDateText} ({userTz})
                </p>
              )}
            </div>
          )}

          {/* Your Library Card */}
          <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-base font-semibold text-text">Your library</h2>
              {entry && (
                <button
                  type="button"
                  aria-label="Remove from library"
                  onClick={() => void removeLibraryEntry(anime.id)}
                  className="flex min-h-9 min-w-9 items-center justify-center rounded-lg text-muted hover:bg-status-dropped/10 hover:text-status-dropped cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Segmented Status Control */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-bg p-1">
              {LIBRARY_STATUSES.map((s) => {
                const selected = entry?.status === s.value;
                return (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() =>
                      void updateLibraryEntry(
                        anime.id,
                        { status: s.value as LibraryStatus },
                        snapshot,
                      )
                    }
                    className={cn(
                      'min-h-10 rounded-lg px-2 text-xs font-medium transition-colors cursor-pointer',
                      selected
                        ? 'accent-gradient text-white shadow-sm'
                        : 'text-muted hover:text-text',
                    )}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>

            {/* Episode Stepper + Progress Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted tabular-nums">
                <span>Episodes</span>
                <span className="font-semibold text-text">
                  {progress} / {totalEps || '?'}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
                <div
                  className="accent-gradient h-full transition-all duration-200"
                  style={{ width: `${totalEps ? pct : 0}%` }}
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease episode"
                  onClick={() =>
                    void updateLibraryEntry(
                      anime.id,
                      { progress: Math.max(0, progress - 1) },
                      snapshot,
                    )
                  }
                  className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-border bg-elevated text-text hover:border-accent/50 cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Increase episode"
                  onClick={() =>
                    void updateLibraryEntry(
                      anime.id,
                      {
                        progress: totalEps > 0 ? Math.min(totalEps, progress + 1) : progress + 1,
                        status: entry?.status ?? 'watching',
                      },
                      snapshot,
                    )
                  }
                  className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-border bg-elevated text-text hover:border-accent/50 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Rating */}
            <div className="space-y-1.5">
              <label htmlFor="detail-rating" className="block text-xs text-muted">
                Your rating
              </label>
              <select
                id="detail-rating"
                value={entry?.rating ?? ''}
                onChange={(e) =>
                  void updateLibraryEntry(
                    anime.id,
                    {
                      rating: e.target.value ? Number(e.target.value) : null,
                      status: entry?.status ?? 'watching',
                    },
                    snapshot,
                  )
                }
                className="h-11 w-full rounded-xl border border-border bg-elevated px-3 text-xs text-text tabular-nums"
              >
                <option value="">Not rated</option>
                {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    ★ {n} / 10
                  </option>
                ))}
              </select>
            </div>

            {/* Add to Wishlist */}
            <button
              type="button"
              onClick={() => void toggleWishlist(anime.id, snapshot)}
              className={cn(
                'flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors cursor-pointer',
                inWishlist
                  ? 'border-accent/60 bg-accent/15 text-accent'
                  : 'border-border bg-elevated text-text hover:border-accent/50',
              )}
            >
              {inWishlist ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{inWishlist ? 'In wishlist' : 'Add to wishlist'}</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
