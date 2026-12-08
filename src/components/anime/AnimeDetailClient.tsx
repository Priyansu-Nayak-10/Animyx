'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  Bookmark,
  Check,
  Minus,
  Play,
  Plus,
  Share2,
  Star,
  Trash2,
} from 'lucide-react';
import type { AnimeDetail, AnimeRelation } from '@/lib/anilist/types';
import type { AnimeSnapshot } from '@/lib/actions/snapshot';
import { createClient } from '@/lib/supabase/client';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useToast } from '@/components/ui/Toast';
import { AddToListMenu } from '@/components/anime/AddToListMenu';
import { LIBRARY_STATUSES, type LibraryStatus } from '@/components/ui/StatusBadge';
import { ProgressBar } from '@/components/ui/primitives';
import { cn, getAnimeTitle, getPosterUrl } from '@/lib/utils';

type DetailTab = 'overview' | 'characters' | 'relations' | 'recommended';

function formatRelationLabel(relType: string): string {
  return relType
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function formatCompactFans(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(2)}M fans`;
  if (count >= 1_000) return `${Math.round(count / 1_000)}K fans`;
  return `${count} fans`;
}

export function AnimeDetailClient({ anime }: { anime: AnimeDetail }) {
  const {
    user,
    entries,
    wishlist,
    updateLibraryEntry,
    removeLibraryEntry,
    toggleWishlist,
    updateWishlistAlerts,
  } = useLibrary();
  const { showToast } = useToast();
  const [supabase] = useState(() => createClient());

  const [tab, setTab] = useState<DetailTab>('overview');
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);
  const [trailerLoaded, setTrailerLoaded] = useState(false);
  const [telegramConnected, setTelegramConnected] = useState(false);

  useEffect(() => {
    if (!user) {
      setTelegramConnected(false);
      return;
    }
    let cancelled = false;
    void supabase
      .from('telegram_links')
      .select('chat_id')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setTelegramConnected(Boolean(data?.chat_id));
      });
    return () => {
      cancelled = true;
    };
  }, [user, supabase]);

  const title = getAnimeTitle(anime);
  const poster = getPosterUrl(anime);
  const hasRealBanner = Boolean(anime.banner && anime.banner !== poster);
  const entry = entries.get(anime.id);
  const wish = wishlist.get(anime.id);
  const inWishlist = Boolean(wish);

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

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('Link copied to clipboard!', 'success');
    } catch {
      showToast('Could not copy link', 'error');
    }
  };

  const topRank =
    anime.rankings.find((r) => r.type === 'RATED' && r.allTime) ?? anime.rankings[0];

  const seasonText =
    anime.season && anime.year
      ? `${anime.season.charAt(0) + anime.season.slice(1).toLowerCase()} ${anime.year}`
      : anime.year
        ? String(anime.year)
        : 'TBA';

  const infoItems = [
    { label: 'Studio', value: anime.studios.join(', ') || 'Unknown' },
    { label: 'Format', value: anime.format || 'Unknown' },
    { label: 'Status', value: anime.status },
    { label: 'Season', value: seasonText },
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
  const synopsisText = anime.synopsis || 'No synopsis available.';
  const isLongSynopsis = synopsisText.length > 300;
  const youtubeId = anime.trailer?.site === 'youtube' ? anime.trailer.id : null;

  return (
    <div className="space-y-5">
      {/* Compact Hero (~260px) */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="relative h-[140px] w-full sm:h-[155px]">
          {hasRealBanner && anime.banner ? (
            <Image
              src={anime.banner}
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover opacity-55"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-b from-accent-from/35 via-accent-to/15 to-card" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-card via-card/45 to-transparent" />
        </div>

        <div className="relative z-10 -mt-14 flex flex-col gap-5 px-5 pb-5 sm:flex-row sm:items-end sm:px-6">
          <div className="relative aspect-[2/3] w-[120px] shrink-0 overflow-hidden rounded-[14px] border border-border bg-elevated shadow-2xl">
            {poster ? (
              <Image src={poster} alt={title} fill priority sizes="120px" className="object-cover" />
            ) : (
              <div className="accent-gradient h-full w-full opacity-50" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              {anime.score && (
                <span className="inline-flex items-center gap-1 rounded-full border border-accent/50 bg-accent-tint px-3 py-0.5 font-semibold text-text">
                  <Star className="h-3.5 w-3.5 fill-accent text-accent" aria-hidden="true" />
                  {anime.score.toFixed(1)}
                </span>
              )}
              {topRank && (
                <span className="inline-flex items-center rounded-full border border-border bg-elevated px-3 py-0.5 text-muted">
                  Rank #{topRank.rank}
                </span>
              )}
              {anime.popularity && (
                <span className="inline-flex items-center rounded-full border border-border bg-elevated px-3 py-0.5 text-muted">
                  {formatCompactFans(anime.popularity)}
                </span>
              )}
            </div>

            <h1 className="font-heading text-2xl font-bold leading-tight text-text sm:text-3xl">
              {title}
            </h1>

            <p className="text-xs text-muted">
              {[
                anime.format,
                anime.episodes ? `${anime.episodes} episodes` : null,
                anime.status,
                seasonText !== 'TBA' ? seasonText : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>

            <div className="flex flex-wrap gap-1.5">
              {anime.genres.map((g) => (
                <Link
                  key={g}
                  href={`/discover?genres=${encodeURIComponent(g)}`}
                  className="rounded-full border border-border bg-elevated px-3 py-0.5 text-xs text-muted transition-colors hover:border-accent/60 hover:text-text"
                >
                  {g}
                </Link>
              ))}
            </div>

            {/* Action Row */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void toggleWishlist(anime.id, snapshot)}
                className={cn(
                  'inline-flex min-h-11 items-center gap-2 rounded-[11px] px-4 text-xs font-semibold transition-opacity cursor-pointer',
                  inWishlist
                    ? 'border border-accent bg-accent-tint text-accent'
                    : 'accent-gradient text-white hover:opacity-95',
                )}
              >
                {inWishlist ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{inWishlist ? 'In wishlist' : 'Add to wishlist'}</span>
              </button>

              <AddToListMenu anilistId={anime.id} variant="secondary" />

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex min-h-11 items-center gap-2 rounded-[11px] border border-border bg-elevated px-4 text-xs font-medium text-text transition-colors hover:border-accent/50 cursor-pointer"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                <span>Share</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Two Columns (18px gap) */}
      <div className="flex flex-col gap-[18px] lg:flex-row lg:items-start">
        {/* Left Column */}
        <div className="min-w-0 flex-1 space-y-4">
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
                    'min-h-10 shrink-0 rounded-full border px-4 text-xs font-semibold transition-colors cursor-pointer',
                    active
                      ? 'border-accent bg-accent-tint text-text'
                      : 'border-border bg-card text-muted hover:text-text',
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {tab === 'overview' && (
            <div className="space-y-4">
              {/* 1. Synopsis (5-line clamp + Read more) */}
              <section className="rounded-2xl border border-border bg-card p-[18px] space-y-2.5">
                <h2 className="font-heading text-base font-bold text-text">Synopsis</h2>
                <p
                  className={cn(
                    'text-sm leading-relaxed text-muted whitespace-pre-line',
                    !synopsisExpanded && isLongSynopsis && 'line-clamp-5',
                  )}
                >
                  {synopsisText}
                </p>
                {isLongSynopsis && (
                  <button
                    type="button"
                    onClick={() => setSynopsisExpanded((v) => !v)}
                    className="text-xs font-semibold text-accent hover:underline cursor-pointer"
                  >
                    {synopsisExpanded ? 'Show less' : 'Read more'}
                  </button>
                )}
              </section>

              {/* 2. Compact Click-to-Load Trailer (max-w-520px, max-h-300px) */}
              {youtubeId && (
                <section className="rounded-2xl border border-border bg-card p-[18px] space-y-3">
                  <h2 className="font-heading text-base font-bold text-text">Trailer</h2>
                  <div className="relative aspect-video w-full max-w-[520px] max-h-[300px] overflow-hidden rounded-xl border border-border bg-black">
                    {trailerLoaded ? (
                      <iframe
                        title={`${title} trailer`}
                        src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="h-full w-full border-0"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setTrailerLoaded(true)}
                        aria-label={`Play ${title} trailer`}
                        className="group relative flex h-full w-full items-center justify-center cursor-pointer"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`}
                          alt={`${title} trailer thumbnail`}
                          className="h-full w-full object-cover opacity-80 transition-opacity group-hover:opacity-100"
                        />
                        <div className="accent-gradient relative z-10 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl transition-transform group-hover:scale-105">
                          <Play className="ml-0.5 h-6 w-6 fill-current" aria-hidden="true" />
                        </div>
                      </button>
                    )}
                  </div>
                </section>
              )}

              {/* 3. Information (3-column grid) */}
              <section className="rounded-2xl border border-border bg-card p-[18px] space-y-3">
                <h2 className="font-heading text-base font-bold text-text">Information</h2>
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {infoItems.map((item) => (
                    <div key={item.label} className="space-y-0.5">
                      <dt className="text-[11px] font-medium text-label">{item.label}</dt>
                      <dd className="text-xs font-semibold text-text">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              {/* 4. Characters (round avatars, horizontal scroll if > 6) */}
              {anime.characters.length > 0 && (
                <section className="rounded-2xl border border-border bg-card p-[18px] space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-heading text-base font-bold text-text">Characters</h2>
                    <button
                      type="button"
                      onClick={() => setTab('characters')}
                      className="text-xs font-semibold text-accent hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  <div
                    className={cn(
                      anime.characters.length > 6
                        ? 'no-scrollbar flex gap-4 overflow-x-auto pb-1'
                        : 'grid grid-cols-3 gap-4 sm:grid-cols-6',
                    )}
                  >
                    {anime.characters.map((c) => (
                      <div
                        key={c.id}
                        className="flex w-24 shrink-0 flex-col items-center text-center space-y-1.5"
                      >
                        <div className="relative h-16 w-16 overflow-hidden rounded-full border border-border bg-elevated">
                          {c.image && (
                            <Image
                              src={c.image}
                              alt={c.name}
                              fill
                              sizes="64px"
                              className="object-cover"
                            />
                          )}
                        </div>
                        <p className="line-clamp-1 w-full text-xs font-semibold text-text">
                          {c.name}
                        </p>
                        <p className="text-[11px] text-muted">{c.role}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {tab === 'characters' && (
            <section>
              {anime.characters.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted">
                  No character data available.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {anime.characters.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-col items-center rounded-2xl border border-border bg-card p-4 text-center space-y-2"
                    >
                      <div className="relative h-20 w-20 overflow-hidden rounded-full border border-border bg-elevated">
                        {c.image && (
                          <Image
                            src={c.image}
                            alt={c.name}
                            fill
                            sizes="80px"
                            className="object-cover"
                          />
                        )}
                      </div>
                      <p className="line-clamp-1 text-xs font-semibold text-text">{c.name}</p>
                      <p className="text-[11px] text-muted">{c.role}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'relations' && (
            <section className="space-y-4">
              {groupedRelations.size === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted">
                  No related anime listed.
                </div>
              ) : (
                Array.from(groupedRelations.entries()).map(([relationLabel, items]) => (
                  <div key={relationLabel} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-label">
                      {relationLabel}
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {items.map((rel) => (
                        <Link
                          key={`${relationLabel}-${rel.id}`}
                          href={`/anime/${rel.id}`}
                          className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-xs transition-colors hover:border-accent/50"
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
            <section>
              {anime.recommendations.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted">
                  No recommendations available yet.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                  {anime.recommendations.map((rec) => (
                    <Link key={rec.id} href={`/anime/${rec.id}`} className="group space-y-2">
                      <div className="relative aspect-[2/3] overflow-hidden rounded-[14px] border border-border bg-card transition-all group-hover:border-accent/60">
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

        {/* Right Column (300px, sticky top 72px) */}
        <aside className="w-full shrink-0 space-y-4 lg:sticky lg:top-[72px] lg:w-[300px]">
          {/* 1. Your library */}
          <div className="rounded-2xl border border-border bg-card p-[18px] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-base font-bold text-text">Your library</h2>
              {entry && (
                <button
                  type="button"
                  aria-label="Remove from library"
                  onClick={() => void removeLibraryEntry(anime.id)}
                  className="flex min-h-9 min-w-9 items-center justify-center rounded-lg text-muted hover:bg-danger-border/20 hover:text-danger cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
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
                      'min-h-9 rounded-full border px-3 text-xs font-medium transition-colors cursor-pointer',
                      selected
                        ? 'border-accent bg-accent-tint text-text'
                        : 'border-border bg-input-bg text-muted hover:text-text',
                    )}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted tabular-nums">
                <span>
                  Episodes - {progress} / {totalEps || '?'}
                </span>
              </div>
              <ProgressBar value={progress} max={totalEps || 1} />
              <div className="grid grid-cols-2 gap-2 pt-1">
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
                  className="flex min-h-10 items-center justify-center rounded-[11px] border border-border bg-elevated text-text hover:border-accent/50 cursor-pointer"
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
                  className="flex min-h-10 items-center justify-center rounded-[11px] border border-border bg-elevated text-text hover:border-accent/50 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <select
              aria-label="Your rating"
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
              className="h-11 w-full rounded-[11px] border border-input-border bg-input-bg px-3 text-xs text-text tabular-nums"
            >
              <option value="">Not rated</option>
              {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  ★ {n} / 10
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void toggleWishlist(anime.id, snapshot)}
              className={cn(
                'flex min-h-11 w-full items-center justify-center gap-2 rounded-[11px] px-4 text-sm font-semibold transition-opacity cursor-pointer',
                inWishlist
                  ? 'border border-accent bg-accent-tint text-accent'
                  : 'accent-gradient text-white hover:opacity-95',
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

          {/* 2. Where to watch (one row per service: name left, Open -> right) */}
          {streamingLinks.length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-[18px] space-y-2.5">
              <h2 className="font-heading text-base font-bold text-text">Where to watch</h2>
              <div className="divide-y divide-border/70">
                {streamingLinks.map((link) => (
                  <a
                    key={`${link.name}-${link.url}`}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-10 items-center justify-between py-2 text-xs font-medium text-text transition-colors hover:text-accent"
                  >
                    <span>{link.name}</span>
                    <span className="inline-flex items-center gap-1 text-accent">
                      Open <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* 3. Alert me for */}
          <div className="rounded-2xl border border-border bg-card p-[18px] space-y-3">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
              <h2 className="font-heading text-base font-bold text-text">Alert me for</h2>
            </div>

            <div className="space-y-2">
              {(
                [
                  { key: 'alert_new_release', label: 'New episode' },
                  { key: 'alert_next_season', label: 'Sequel announced' },
                  { key: 'alert_finished', label: 'Finished airing' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className={cn(
                    'flex min-h-9 items-center gap-2.5 text-xs',
                    telegramConnected ? 'cursor-pointer text-text' : 'cursor-not-allowed text-muted/70',
                  )}
                >
                  <input
                    type="checkbox"
                    disabled={!telegramConnected}
                    checked={Boolean(wish?.[item.key])}
                    onChange={(e) =>
                      void updateWishlistAlerts(anime.id, { [item.key]: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-border accent-[#7c3aed]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            {!telegramConnected && (
              <p className="text-[11px] text-muted">
                <Link href="/settings" className="font-medium text-accent hover:underline">
                  Connect Telegram to enable
                </Link>
              </p>
            )}
          </div>

          {/* 4. Relations (max 5) */}
          {anime.relations.length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-[18px] space-y-3">
              <h2 className="font-heading text-base font-bold text-text">Relations</h2>
              <div className="space-y-2.5">
                {anime.relations.slice(0, 5).map((rel) => (
                  <Link
                    key={`${rel.relationType}-${rel.id}`}
                    href={`/anime/${rel.id}`}
                    className="group flex items-center gap-3 rounded-xl border border-border/70 bg-elevated/40 p-2 transition-colors hover:border-accent/50"
                  >
                    <div className="relative h-12 w-9 shrink-0 overflow-hidden rounded-lg bg-elevated">
                      {rel.image && (
                        <Image src={rel.image} alt="" fill sizes="36px" className="object-cover" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-text group-hover:text-accent">
                        {rel.title}
                      </p>
                      <p className="text-[11px] text-muted">
                        {formatRelationLabel(rel.relationType)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
