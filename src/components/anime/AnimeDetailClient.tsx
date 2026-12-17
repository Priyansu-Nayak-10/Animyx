'use client';

import { useEffect, useId, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  BellOff,
  Check,
  Heart,
  Loader2,
  Play,
  Share2,
  Star,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import type { AnimeDetail, FuzzyDate } from '@/lib/anilist/types';
import type { WatchOrderItem } from '@/lib/anilist/watchOrder';
import type { DubStatus } from '@/lib/dubs/mydublist';
import { getAudioLabels } from '@/lib/dubs/audioLabels';
import type { AnimeSnapshot } from '@/lib/actions/snapshot';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useToast } from '@/components/ui/Toast';
import { AddToListMenu } from '@/components/anime/AddToListMenu';
import { Dropdown } from '@/components/ui/Dropdown';
import { type LibraryStatus } from '@/components/ui/StatusBadge';
import { getAllowedStatuses, getStatusLabel } from '@/lib/libraryStatus';
import {
  cn,
  formatStartDateLabel,
  formatStartDateString,
  getAnimeTitle,
  getPosterUrl,
} from '@/lib/utils';

type DetailTab = 'overview' | 'characters' | 'relations' | 'recommended';

const STATUS_DOT_COLOR: Record<string, string> = {
  plan_to_watch: '#fbbf24',
  watching: '#c4b5fd',
  completed: '#4ade80',
};

const RATING_OPTIONS = [
  { value: '', label: 'Not rated' },
  { value: '10', label: '10 · Masterpiece' },
  { value: '9', label: '9 · Great' },
  { value: '8', label: '8 · Very good' },
  { value: '7', label: '7 · Good' },
  { value: '6', label: '6 · Fine' },
  { value: '5', label: '5 · Average' },
  { value: '4', label: '4 · Bad' },
  { value: '3', label: '3 · Very bad' },
  { value: '2', label: '2 · Horrible' },
  { value: '1', label: '1 · Appalling' },
];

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

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatFuzzyRelease(date: FuzzyDate | null, yearFallback: number | null): string {
  const y = date?.year ?? yearFallback;
  if (!y) return 'TBA';
  if (date?.month) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const m = months[date.month - 1];
    if (m) return `${m} ${y}`;
  }
  return String(y);
}

export function AnimeDetailClient({
  anime,
  dubStatus = 'none',
  watchOrder = [],
}: {
  anime: AnimeDetail;
  dubStatus?: DubStatus;
  watchOrder?: WatchOrderItem[];
}) {
  const {
    entries,
    follows,
    dubWatches,
    updateLibraryEntry,
    removeLibraryEntry,
    toggleBell,
    toggleFollow,
    toggleDubWatch,
  } = useLibrary();
  const { showToast } = useToast();
  const ringGradId = useId();

  const [tab, setTab] = useState<DetailTab>('overview');
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);

  const [followPending, setFollowPending] = useState(false);
  const [dubPending, setDubPending] = useState(false);
  const [libraryPending, setLibraryPending] = useState(false);
  const [bellPending, setBellPending] = useState(false);

  const title = getAnimeTitle(anime);
  const poster = getPosterUrl(anime);
  const hasRealBanner = Boolean(anime.banner && anime.banner !== poster);
  const entry = entries.get(anime.id);
  const isUpcoming =
    anime.rawStatus === 'NOT_YET_RELEASED' || anime.status === 'Not yet aired';
  const isWatchingAiring =
    entry?.status === 'watching' &&
    (anime.rawStatus === 'RELEASING' || anime.status === 'Airing');
  const bellOn = entry?.notify_episodes ?? true;
  const isFollowing = follows.has(anime.id);
  const isDubWatching = dubWatches.has(anime.id);
  const showDubWatchButton = dubStatus !== 'full' || isDubWatching;
  const startDateStr = formatStartDateString(anime.startDate);
  const startDateLabel = formatStartDateLabel(startDateStr);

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

  useEffect(() => {
    if (!trailerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setTrailerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [trailerOpen]);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('Link copied', 'success');
    } catch {
      showToast('Could not copy link', 'error');
    }
  };

  const switchTab = (next: DetailTab) => {
    setTab(next);
    setSynopsisExpanded(false);
    if (next !== 'overview' && typeof window !== 'undefined') {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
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
    {
      label: 'Studio',
      value: anime.studios[0] || 'Unknown',
      allStudios: anime.studios.join(', ') || 'Unknown',
      isStudio: anime.studios.length > 0,
    },
    { label: 'Format', value: anime.format || 'Unknown', isStudio: false },
    { label: 'Status', value: anime.status, isStudio: false },
    { label: 'Season', value: seasonText, isStudio: false },
    {
      label: 'Episodes',
      value: anime.episodes ? String(anime.episodes) : 'Unknown',
      isStudio: false,
    },
    {
      label: 'Duration',
      value: anime.duration ? `${anime.duration} min` : 'Unknown',
      isStudio: false,
    },
  ];

  const streamingLinks = anime.externalLinks
    .filter((l) => l.type === 'STREAMING')
    .map((l) => ({ name: l.site, url: l.url }));

  const synopsisText = anime.synopsis || 'No synopsis available.';
  const isLongSynopsis = synopsisText.length > 320;
  const youtubeId = anime.trailer?.site === 'youtube' ? anime.trailer.id : null;

  // SUB / DUB summary labels (never invent a dub episode count)
  const { sub: subLabel, dub: dubLabel, dubTitle } = getAudioLabels(anime, dubStatus);

  // Score ring SVG math (r=26 => circumference ~163.36)
  const scoreValue = anime.score ?? null;
  const ringCircumference = 2 * Math.PI * 26;
  const ringFill =
    scoreValue !== null ? Math.max(0, Math.min(1, scoreValue / 10)) * ringCircumference : 0;

  const metaParts = [
    anime.format,
    anime.episodes ? `${anime.episodes} episodes` : null,
    anime.status,
    seasonText !== 'TBA' ? seasonText : null,
  ].filter(Boolean) as string[];

  const tabItems: Array<{ key: DetailTab; label: string; count?: number }> = [
    { key: 'overview', label: 'Overview' },
    { key: 'characters', label: 'Characters', count: anime.characters.length },
    { key: 'relations', label: 'Relations', count: anime.relations.length },
    { key: 'recommended', label: 'Recommended', count: anime.recommendations.length },
  ];

  const cardSurfaceClass =
    'rounded-[22px] border border-[rgba(196,181,253,0.12)] bg-[radial-gradient(500px_200px_at_10%_-10%,rgba(124,58,237,0.13),transparent),#13131c] p-4 sm:p-[22px]';
  const headingClass =
    'font-[family-name:var(--font-display)] text-[1.7rem] leading-none tracking-[0.06em] bg-[linear-gradient(90deg,#fff,#c4b5fd)] bg-clip-text text-transparent';

  return (
    <div className="mx-auto w-full max-w-[1500px] pb-14 pt-2">
      {/* CINEMATIC HERO */}
      <section className="relative flex min-h-0 items-end overflow-hidden rounded-[26px] border border-[rgba(196,181,253,0.12)] lg:min-h-[380px]">
        {/* Backdrop */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
          {hasRealBanner && anime.banner ? (
            <Image
              src={anime.banner}
              alt=""
              fill
              priority
              unoptimized
              sizes="100vw"
              className="object-cover opacity-35"
            />
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(620px 320px at 82% 15%, rgba(250,204,21,0.22), transparent 70%), radial-gradient(520px 320px at 45% -10%, rgba(124,58,237,0.34), transparent 70%), radial-gradient(500px 300px at 100% 100%, rgba(192,38,211,0.35), transparent 70%), linear-gradient(135deg, #1b1238, #0f0c1c 70%)',
              }}
            />
          )}
          {/* Speed lines */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'repeating-linear-gradient(115deg, transparent 0 22px, rgba(196,181,253,0.045) 22px 24px)',
            }}
          />
          {/* Gradient vignette */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(10,10,15,0.9) 0%, rgba(10,10,15,0.6) 45%, rgba(10,10,15,0.22) 100%), linear-gradient(0deg, #0a0a0f 0%, rgba(10,10,15,0) 48%)',
            }}
          />
          {/* Halftone dots */}
          <div
            className="absolute -top-2.5 -right-2.5 h-[220px] w-[380px]"
            style={{
              background:
                'radial-gradient(circle, rgba(192,38,211,0.55) 1.3px, transparent 1.9px) 0 0 / 11px 11px',
              maskImage: 'linear-gradient(200deg, #000, transparent 70%)',
              WebkitMaskImage: 'linear-gradient(200deg, #000, transparent 70%)',
            }}
          />
          {/* Kanji watermark */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-7 right-10 select-none font-[family-name:var(--font-kanji)] text-[9rem] font-black leading-none text-white opacity-[0.06] sm:text-[15rem]"
          >
            暗
          </div>
        </div>

        {/* Hero Foreground Grid */}
        <div className="relative z-10 grid w-full grid-cols-1 items-end gap-5 p-5 sm:gap-8 sm:p-9 md:grid-cols-[auto_minmax(0,1fr)] xl:grid-cols-[auto_minmax(0,1fr)_230px]">
          {/* Cut-Corner Poster with Violet/Magenta Drop Shadow */}
          <div
            className="shrink-0"
            style={{ filter: 'drop-shadow(0 18px 34px rgba(192,38,211,0.45))' }}
          >
            <div
              className="relative aspect-[2/3] w-[150px] overflow-hidden bg-[linear-gradient(160deg,#1e1b4b,#0a0a0f)] sm:w-[210px]"
              style={{
                clipPath:
                  'polygon(0 0, 100% 0, 100% calc(100% - 26px), calc(100% - 26px) 100%, 0 100%)',
              }}
            >
              {poster ? (
                <Image
                  src={poster}
                  alt={title}
                  fill
                  priority
                  unoptimized
                  sizes="(max-width: 640px) 150px, 210px"
                  className="object-cover"
                />
              ) : (
                <span className="absolute bottom-[-26px] left-2.5 font-[family-name:var(--font-display)] text-[11rem] leading-none text-white opacity-15">
                  {title.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
          </div>

          {/* Title, Meta, Genres, Actions */}
          <div className="min-w-0 flex-1">
            <h1 className="m-0 bg-[linear-gradient(90deg,#fff,#e4d8ff_60%,#f0abfc)] bg-clip-text font-[family-name:var(--font-display)] text-[2.5rem] leading-[0.98] tracking-[0.03em] text-transparent text-balance sm:text-[3.1rem] xl:text-[3.6rem]">
              {title}
            </h1>

            {metaParts.length > 0 && (
              <p className="mt-3 text-[0.95rem] text-[#b9b5d6]">
                {metaParts.map((part, idx) => (
                  <span key={`${part}-${idx}`}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="mx-2 text-[#7c3aed]">
                        /
                      </span>
                    )}
                    {part}
                  </span>
                ))}
              </p>
            )}

            {anime.genres.length > 0 && (
              <div className="mt-3.5 flex flex-wrap gap-2">
                {anime.genres.map((g) => (
                  <Link
                    key={g}
                    href={`/explore?genres=${encodeURIComponent(g)}`}
                    className="rounded-full border border-[rgba(124,58,237,0.4)] bg-[rgba(124,58,237,0.16)] px-3.5 py-1 text-[0.78rem] text-[#c4b5fd] transition-colors hover:border-[#a855f7] hover:text-white"
                  >
                    {g}
                  </Link>
                ))}
              </div>
            )}

            {/* Audio / Release Availability (SUB & DUB) */}
            {(subLabel || dubLabel) && (
              <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
                {subLabel && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[rgba(13,13,21,0.72)] px-2.5 py-1 font-semibold text-[#e9d5ff] tabular-nums">
                    {subLabel}
                  </span>
                )}
                {dubLabel && (
                  <span
                    title={dubTitle}
                    className={cn(
                      'inline-flex items-center rounded-lg border px-2.5 py-1 font-semibold tabular-nums',
                      dubStatus === 'full'
                        ? 'border-[#a855f7]/50 bg-[#7c3aed]/25 text-white'
                        : dubStatus === 'partial'
                          ? 'border-[#c026d3]/45 bg-[#c026d3]/18 text-[#f0abfc]'
                          : 'border-[rgba(196,181,253,0.12)] bg-[rgba(13,13,21,0.55)] text-[#7a76a0]',
                    )}
                  >
                    {dubLabel}
                  </span>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {isUpcoming && (
                <button
                  type="button"
                  disabled={followPending}
                  onClick={async () => {
                    if (followPending) return;
                    setFollowPending(true);
                    try {
                      await toggleFollow(anime.id, {
                        ...snapshot,
                        start_date: startDateStr,
                      });
                    } finally {
                      setFollowPending(false);
                    }
                  }}
                  className={cn(
                    'inline-flex h-11 items-center gap-2 rounded-[14px] px-4 text-[0.9rem] font-semibold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed sm:h-12 sm:px-5',
                    isFollowing
                      ? 'border border-[#a855f7] bg-[rgba(124,58,237,0.22)] text-[#e9d5ff]'
                      : 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_6px_24px_rgba(192,38,211,0.5)] hover:-translate-y-0.5',
                  )}
                >
                  {followPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : isFollowing ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Bell className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{followPending ? 'Saving...' : isFollowing ? 'Following' : 'Follow'}</span>
                  <span className="text-[11px] opacity-80">· {startDateLabel}</span>
                </button>
              )}

              <AddToListMenu
                anilistId={anime.id}
                airingStatus={anime.rawStatus ?? anime.status}
                snapshot={snapshot}
                variant="primary"
              />

              {showDubWatchButton && (
                <button
                  type="button"
                  disabled={dubPending}
                  aria-pressed={isDubWatching}
                  onClick={async () => {
                    if (dubPending) return;
                    setDubPending(true);
                    try {
                      await toggleDubWatch(
                        anime.id,
                        {
                          ...snapshot,
                          synopsis: anime.synopsis || null,
                          year: anime.year ?? null,
                        },
                        dubStatus,
                      );
                    } finally {
                      setDubPending(false);
                    }
                  }}
                  className={cn(
                    'inline-flex h-11 items-center gap-2 rounded-[14px] border px-4 text-[0.9rem] font-semibold backdrop-blur-md transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed sm:h-12 sm:px-5',
                    isDubWatching
                      ? 'border-[#a855f7] bg-[rgba(124,58,237,0.22)] text-[#e9d5ff]'
                      : 'border-[rgba(196,181,253,0.12)] bg-[rgba(19,19,28,0.78)] text-[#f5f3ff] hover:border-[#7c3aed] hover:bg-[rgba(124,58,237,0.25)]',
                  )}
                >
                  {dubPending ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#c4b5fd]" aria-hidden="true" />
                  ) : isDubWatching ? (
                    <Check className="h-4 w-4 text-[#e879f9]" aria-hidden="true" />
                  ) : (
                    <Bell className="h-4 w-4 text-[#c4b5fd]" aria-hidden="true" />
                  )}
                  <span>
                    {dubPending ? 'Saving...' : isDubWatching ? 'Dub watch on' : 'Notify me for dub'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex h-11 items-center gap-2 rounded-[14px] border border-[rgba(196,181,253,0.12)] bg-[rgba(19,19,28,0.78)] px-4 text-[0.9rem] font-semibold text-[#f5f3ff] backdrop-blur-md transition-colors hover:border-[#7c3aed] hover:bg-[rgba(124,58,237,0.25)] cursor-pointer sm:h-12 sm:px-5"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                <span>Share</span>
              </button>
            </div>
          </div>

          {/* Right Stats Panel */}
          <div className="grid grid-cols-2 items-center gap-3 rounded-[20px] border border-[rgba(196,181,253,0.12)] bg-[rgba(13,13,21,0.62)] p-[18px] backdrop-blur-md md:col-span-2 md:grid-cols-[auto_1fr_1fr] xl:col-span-1 xl:grid-cols-1">
            <div
              className="relative col-span-2 grid h-[62px] w-[62px] place-items-center justify-self-center md:col-span-1 xl:mb-1"
              aria-label={
                scoreValue !== null ? `Score ${scoreValue.toFixed(1)} out of 10` : 'Not yet scored'
              }
            >
              <svg viewBox="0 0 62 62" className="absolute inset-0 h-full w-full">
                <defs>
                  <linearGradient id={ringGradId} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#7c3aed" />
                    <stop offset="1" stopColor="#e879f9" />
                  </linearGradient>
                </defs>
                <circle
                  cx="31"
                  cy="31"
                  r="26"
                  fill="#0d0b17"
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="5"
                />
                {scoreValue !== null && (
                  <circle
                    cx="31"
                    cy="31"
                    r="26"
                    fill="none"
                    stroke={`url(#${ringGradId})`}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={`${ringFill.toFixed(1)} ${ringCircumference.toFixed(1)}`}
                    transform="rotate(-90 31 31)"
                  />
                )}
              </svg>
              <b className="relative z-10 font-[family-name:var(--font-display)] text-[1.6rem] leading-none tracking-[0.03em] text-[#f5f3ff]">
                {scoreValue !== null ? scoreValue.toFixed(1) : '—'}
              </b>
            </div>

            <span className="inline-flex w-full items-center gap-2 rounded-full border border-[rgba(196,181,253,0.12)] bg-[rgba(13,13,21,0.7)] px-3.5 py-2 text-[0.82rem] font-medium text-[#d9d5f2] backdrop-blur-sm">
              <Trophy className="h-[15px] w-[15px] shrink-0 text-[#e879f9]" aria-hidden="true" />
              <span className="truncate">
                {topRank ? `Rank #${topRank.rank}` : 'Unranked'}
              </span>
            </span>

            <span className="inline-flex w-full items-center gap-2 rounded-full border border-[rgba(196,181,253,0.12)] bg-[rgba(13,13,21,0.7)] px-3.5 py-2 text-[0.82rem] font-medium text-[#d9d5f2] backdrop-blur-sm">
              <Heart
                className="h-[15px] w-[15px] shrink-0 fill-current text-[#e879f9]"
                aria-hidden="true"
              />
              <span className="truncate">
                {anime.popularity ? formatCompactFans(anime.popularity) : 'Popularity N/A'}
              </span>
            </span>
          </div>
        </div>
      </section>

      {/* SCROLLABLE TABS BAR (NOT FIXED / NOT STICKY) */}
      <nav
        role="tablist"
        aria-label="Anime detail sections"
        className="my-[18px] flex gap-2.5 overflow-x-auto rounded-[18px] border border-[rgba(196,181,253,0.12)] bg-[rgba(19,19,28,0.82)] p-2 backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabItems.map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => switchTab(item.key)}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-[12px] px-[18px] py-2.5 text-[0.9rem] font-medium transition-all cursor-pointer',
                active
                  ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_6px_20px_rgba(192,38,211,0.45)]'
                  : 'text-[#b9b5d6] hover:bg-[rgba(124,58,237,0.16)] hover:text-[#f5f3ff]',
              )}
            >
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <em
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[0.7rem] not-italic',
                    active ? 'bg-white/22 text-white' : 'bg-white/8 text-[#c4b5fd]',
                  )}
                >
                  {item.count}
                </em>
              )}
            </button>
          );
        })}
      </nav>

      {/* TWO-COLUMN CONTENT */}
      <div className="grid grid-cols-1 items-start gap-[22px] xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* MAIN COLUMN */}
        <div className="grid min-w-0 gap-[22px]">
          {tab === 'overview' && (
            <>
              {/* Synopsis beside Trailer */}
              <div
                className={cn(
                  'grid grid-cols-1 gap-[22px]',
                  youtubeId ? 'md:grid-cols-[minmax(0,1fr)_minmax(300px,44%)]' : '',
                )}
              >
                <section className={cn(cardSurfaceClass, 'flex flex-col')}>
                  <div className="mb-4 flex items-center justify-between gap-2.5">
                    <h2 className={headingClass}>Synopsis</h2>
                  </div>
                  <p
                    className={cn(
                      'm-0 whitespace-pre-line text-[0.96rem] leading-[1.7] text-[#c9c4e6]',
                      !synopsisExpanded && isLongSynopsis && 'line-clamp-7',
                    )}
                  >
                    {synopsisText}
                  </p>
                  {isLongSynopsis && (
                    <button
                      type="button"
                      onClick={() => setSynopsisExpanded((v) => !v)}
                      className="mt-3 self-start text-[0.84rem] font-semibold text-[#c4b5fd] hover:text-white hover:underline cursor-pointer"
                    >
                      {synopsisExpanded ? 'Show less' : 'Read more'}
                    </button>
                  )}
                </section>

                {youtubeId && (
                  <section className={cn(cardSurfaceClass, 'flex flex-col')}>
                    <div className="mb-4 flex items-center justify-between gap-2.5">
                      <h2 className={headingClass}>Trailer</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTrailerOpen(true)}
                      aria-label={`Play ${title} trailer`}
                      className="group relative mt-auto grid aspect-video w-full place-items-center overflow-hidden rounded-[18px] border border-[rgba(196,181,253,0.12)] bg-[#0a0a0f] cursor-pointer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`}
                        alt={`${title} trailer thumbnail`}
                        className="absolute inset-0 h-full w-full object-cover opacity-70 transition-opacity group-hover:opacity-90"
                      />
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background:
                            'repeating-linear-gradient(115deg, transparent 0 22px, rgba(196,181,253,0.04) 22px 24px)',
                        }}
                      />
                      <span className="relative z-10 grid h-[76px] w-[76px] place-items-center rounded-full bg-[linear-gradient(135deg,#7c3aed,#c026d3)] shadow-[0_10px_36px_rgba(192,38,211,0.6)] transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none">
                        <span
                          aria-hidden="true"
                          className="absolute -inset-2.5 animate-ping rounded-full border-2 border-[#e879f9]/45 motion-reduce:animate-none"
                        />
                        <Play className="ml-0.5 h-7 w-7 fill-white text-white" aria-hidden="true" />
                      </span>
                      <span className="absolute bottom-3.5 left-4 z-10 rounded-full border border-[rgba(196,181,253,0.12)] bg-[rgba(10,10,15,0.75)] px-3 py-1 text-[0.7rem] tracking-[0.18em] text-[#d9d5f2]">
                        OFFICIAL TRAILER
                      </span>
                    </button>
                  </section>
                )}
              </div>

              {/* Characters Row */}
              {anime.characters.length > 0 && (
                <section className={cardSurfaceClass}>
                  <div className="mb-4 flex items-center justify-between gap-2.5">
                    <h2 className={headingClass}>Characters</h2>
                    <button
                      type="button"
                      onClick={() => switchTab('characters')}
                      className="text-[0.84rem] font-semibold text-[#c4b5fd] hover:text-white hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  <div className="grid auto-cols-[minmax(96px,1fr)] grid-flow-col gap-3 overflow-x-auto px-1 pt-1.5 pb-3 [scrollbar-color:#2c2748_transparent] [scrollbar-width:thin]">
                    {anime.characters.map((c) => {
                      const isMain = c.role.toUpperCase() === 'MAIN';
                      return (
                        <div key={c.id} className="group text-center">
                          <div
                            className={cn(
                              'mx-auto grid h-[86px] w-[86px] place-items-center rounded-full p-[3px] transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_10px_24px_rgba(192,38,211,0.5)] motion-reduce:transition-none',
                              isMain
                                ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)]'
                                : 'bg-[rgba(196,181,253,0.25)]',
                            )}
                          >
                            <div className="relative h-full w-full overflow-hidden rounded-full border-[3px] border-[#13131c] bg-[#1c1c27]">
                              {c.image ? (
                                <Image
                                  src={c.image}
                                  alt={c.name}
                                  fill
                                  unoptimized
                                  sizes="86px"
                                  className="object-cover"
                                />
                              ) : (
                                <span className="flex h-full w-full items-center justify-center text-sm font-bold text-white">
                                  {getInitials(c.name)}
                                </span>
                              )}
                            </div>
                          </div>
                          <b className="mt-2.5 block line-clamp-1 text-[0.84rem] font-semibold leading-tight text-[#f5f3ff]">
                            {c.name}
                          </b>
                          <small
                            className={cn(
                              'mt-0.5 block text-[0.62rem] tracking-[0.14em]',
                              isMain ? 'text-[#c4b5fd]' : 'text-[#7a76a0]',
                            )}
                          >
                            {c.role}
                          </small>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Watch order (by release date) */}
              {watchOrder.length > 1 && (
                <section className={cardSurfaceClass}>
                  <div className="mb-4 flex items-center justify-between gap-2.5">
                    <h2 className={headingClass}>Watch order (by release date)</h2>
                    <span className="text-xs font-medium text-[#7a76a0] tabular-nums">
                      {watchOrder.length} entries
                    </span>
                  </div>
                  <ol className="space-y-2.5">
                    {watchOrder.map((item, idx) => {
                      const isCurrent = item.id === anime.id;
                      const releaseLabel = formatFuzzyRelease(item.startDate, item.year);
                      const rowContent = (
                        <div
                          className={cn(
                            'flex items-center gap-3 rounded-[14px] border p-2.5 transition-all',
                            isCurrent
                              ? 'border-[#a855f7] bg-[#17102b] shadow-[0_0_18px_rgba(192,38,211,0.28)]'
                              : 'border-[rgba(196,181,253,0.12)] bg-[#0f0f18] hover:translate-x-1 hover:border-[rgba(124,58,237,0.5)]',
                          )}
                        >
                          <span
                            className={cn(
                              'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums',
                              isCurrent
                                ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white'
                                : 'bg-[#191927] text-[#a9a5c4]',
                            )}
                          >
                            {idx + 1}
                          </span>
                          <div
                            className="relative aspect-[2/3] w-10 shrink-0 overflow-hidden bg-[#191927]"
                            style={{
                              clipPath:
                                'polygon(0 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%)',
                            }}
                          >
                            {item.image && (
                              <Image
                                src={item.image}
                                alt=""
                                fill
                                unoptimized
                                sizes="40px"
                                className="object-cover"
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-[#f5f3ff]">
                              {item.title}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#a9a5c4]">
                              <span
                                className={cn(
                                  'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                                  isCurrent
                                    ? 'bg-[#a855f7]/25 text-[#e9d5ff]'
                                    : 'border border-[rgba(124,58,237,0.36)] bg-[rgba(124,58,237,0.16)] text-[#c4b5fd]',
                                )}
                              >
                                {isCurrent ? 'Current' : item.relationLabel}
                              </span>
                              {item.format && <span>{item.format}</span>}
                              {item.episodes && (
                                <span className="tabular-nums">· {item.episodes} eps</span>
                              )}
                              <span className="tabular-nums">· {releaseLabel}</span>
                            </div>
                          </div>
                        </div>
                      );

                      return (
                        <li key={item.id}>
                          {isCurrent ? (
                            <div aria-current="page">{rowContent}</div>
                          ) : (
                            <Link href={`/anime/${item.id}`} className="block">
                              {rowContent}
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </section>
              )}

              {/* Recommended Row */}
              {anime.recommendations.length > 0 && (
                <section className={cardSurfaceClass}>
                  <div className="mb-4 flex items-center justify-between gap-2.5">
                    <h2 className={headingClass}>Recommended</h2>
                    <button
                      type="button"
                      onClick={() => switchTab('recommended')}
                      className="text-[0.84rem] font-semibold text-[#c4b5fd] hover:text-white hover:underline cursor-pointer"
                    >
                      View all ({anime.recommendations.length})
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-x-4 gap-y-6 lg:grid-cols-6">
                    {anime.recommendations.slice(0, 6).map((rec) => (
                      <Link
                        key={rec.id}
                        href={`/anime/${rec.id}`}
                        className="group block transition-all duration-300 hover:-translate-y-1.5 motion-reduce:transition-none"
                      >
                        <div
                          className="relative aspect-[2/3] w-full overflow-hidden bg-[#191927]"
                          style={{
                            clipPath:
                              'polygon(0 0, 100% 0, 100% calc(100% - 18px), calc(100% - 18px) 100%, 0 100%)',
                          }}
                        >
                          {rec.image ? (
                            <Image
                              src={rec.image}
                              alt={rec.title}
                              fill
                              unoptimized
                              sizes="(max-width: 768px) 33vw, 18vw"
                              className="object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center font-[family-name:var(--font-display)] text-5xl text-white/15">
                              {rec.title.slice(0, 1)}
                            </span>
                          )}
                          {rec.score !== null && (
                            <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 rounded-full border border-[rgba(196,181,253,0.12)] bg-[rgba(10,10,15,0.72)] px-2 py-0.5 text-[0.7rem] font-semibold text-[#f5f3ff]">
                              <Star
                                className="h-3 w-3 fill-[#fbbf24] text-[#fbbf24]"
                                aria-hidden="true"
                              />
                              {rec.score.toFixed(1)}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2.5 line-clamp-2 text-[0.86rem] font-semibold leading-snug text-[#f5f3ff] group-hover:text-[#c4b5fd]">
                          {rec.title}
                        </h3>
                        {rec.format && (
                          <p className="mt-0.5 text-[0.74rem] text-[#7a76a0]">{rec.format}</p>
                        )}
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {tab === 'characters' && (
            <section className={cardSurfaceClass}>
              <div className="mb-4 flex items-center justify-between">
                <h2 className={headingClass}>Characters</h2>
              </div>
              {anime.characters.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#7a76a0]">
                  No character data available.
                </p>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(135px,1fr))] gap-x-4 gap-y-6">
                  {anime.characters.map((c) => {
                    const isMain = c.role.toUpperCase() === 'MAIN';
                    return (
                      <div key={c.id} className="group text-center">
                        <div
                          className={cn(
                            'mx-auto grid h-[108px] w-[108px] place-items-center rounded-full p-[3px] transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_10px_24px_rgba(192,38,211,0.5)] motion-reduce:transition-none',
                            isMain
                              ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)]'
                              : 'bg-[rgba(196,181,253,0.25)]',
                          )}
                        >
                          <div className="relative h-full w-full overflow-hidden rounded-full border-[3px] border-[#13131c] bg-[#1c1c27]">
                            {c.image ? (
                              <Image
                                src={c.image}
                                alt={c.name}
                                fill
                                unoptimized
                                sizes="108px"
                                className="object-cover"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center text-lg font-bold text-white">
                                {getInitials(c.name)}
                              </span>
                            )}
                          </div>
                        </div>
                        <b className="mt-2.5 block line-clamp-1 text-[0.92rem] font-semibold text-[#f5f3ff]">
                          {c.name}
                        </b>
                        <small
                          className={cn(
                            'mt-0.5 block text-[0.66rem] tracking-[0.14em]',
                            isMain ? 'text-[#c4b5fd]' : 'text-[#7a76a0]',
                          )}
                        >
                          {c.role}
                        </small>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {tab === 'relations' && (
            <section className={cardSurfaceClass}>
              <div className="mb-4 flex items-center justify-between">
                <h2 className={headingClass}>Relations</h2>
              </div>
              {anime.relations.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#7a76a0]">
                  No related anime listed.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {anime.relations.map((rel) => (
                    <Link
                      key={`${rel.relationType}-${rel.id}`}
                      href={`/anime/${rel.id}`}
                      className="flex items-center gap-3.5 rounded-[14px] border border-[rgba(196,181,253,0.12)] bg-[#0f0f18] p-3.5 transition-all hover:translate-x-1 hover:border-[rgba(124,58,237,0.5)]"
                    >
                      <div
                        className="relative aspect-[2/3] w-14 shrink-0 overflow-hidden bg-[#191927]"
                        style={{
                          clipPath:
                            'polygon(0 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%)',
                        }}
                      >
                        {rel.image && (
                          <Image
                            src={rel.image}
                            alt=""
                            fill
                            unoptimized
                            sizes="56px"
                            className="object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <b className="block text-[0.98rem] font-semibold text-[#f5f3ff]">
                          {rel.title}
                        </b>
                        <span className="mt-1.5 inline-block rounded-full border border-[rgba(124,58,237,0.36)] bg-[rgba(124,58,237,0.18)] px-2.5 py-0.5 text-[0.68rem] font-semibold tracking-[0.06em] text-[#c4b5fd]">
                          {formatRelationLabel(rel.relationType)}
                          {rel.format ? ` · ${rel.format}` : ''}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'recommended' && (
            <section className={cardSurfaceClass}>
              <div className="mb-4 flex items-center justify-between">
                <h2 className={headingClass}>Recommended</h2>
              </div>
              {anime.recommendations.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#7a76a0]">
                  No recommendations available yet.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-5">
                  {anime.recommendations.map((rec) => (
                    <Link
                      key={rec.id}
                      href={`/anime/${rec.id}`}
                      className="group block transition-all duration-300 hover:-translate-y-1.5 motion-reduce:transition-none"
                    >
                      <div
                        className="relative aspect-[2/3] w-full overflow-hidden bg-[#191927]"
                        style={{
                          clipPath:
                            'polygon(0 0, 100% 0, 100% calc(100% - 18px), calc(100% - 18px) 100%, 0 100%)',
                        }}
                      >
                        {rec.image ? (
                          <Image
                            src={rec.image}
                            alt={rec.title}
                            fill
                            unoptimized
                            sizes="(max-width: 768px) 33vw, 20vw"
                            className="object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center font-[family-name:var(--font-display)] text-5xl text-white/15">
                            {rec.title.slice(0, 1)}
                          </span>
                        )}
                        {rec.score !== null && (
                          <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 rounded-full border border-[rgba(196,181,253,0.12)] bg-[rgba(10,10,15,0.72)] px-2 py-0.5 text-[0.7rem] font-semibold text-[#f5f3ff]">
                            <Star
                              className="h-3 w-3 fill-[#fbbf24] text-[#fbbf24]"
                              aria-hidden="true"
                            />
                            {rec.score.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2.5 line-clamp-2 text-[0.86rem] font-semibold leading-snug text-[#f5f3ff] group-hover:text-[#c4b5fd]">
                        {rec.title}
                      </h3>
                      {rec.format && (
                        <p className="mt-0.5 text-[0.74rem] text-[#7a76a0]">{rec.format}</p>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* SIDEBAR */}
        <aside className="grid grid-cols-1 gap-[22px] md:grid-cols-2 xl:grid-cols-1">
          {/* Your Library */}
          <section className={cardSurfaceClass}>
            <div className="mb-4 flex items-center justify-between gap-2.5">
              <h2 className={headingClass}>Your library</h2>
              {entry && (
                <button
                  type="button"
                  disabled={libraryPending}
                  aria-label="Remove from library"
                  onClick={async () => {
                    if (libraryPending) return;
                    setLibraryPending(true);
                    try {
                      await removeLibraryEntry(anime.id);
                    } finally {
                      setLibraryPending(false);
                    }
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#7a76a0] transition-colors hover:bg-[#7f1d1d]/25 hover:text-[#fca5a5] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  {libraryPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>

            <div className="grid gap-2">
              {getAllowedStatuses(anime.rawStatus ?? anime.status).map((statusVal) => {
                const selected = entry?.status === statusVal;
                const dotColor = STATUS_DOT_COLOR[statusVal] ?? '#c4b5fd';
                return (
                  <button
                    key={statusVal}
                    type="button"
                    disabled={libraryPending}
                    aria-pressed={selected}
                    onClick={async () => {
                      if (libraryPending) return;
                      setLibraryPending(true);
                      try {
                        await updateLibraryEntry(
                          anime.id,
                          { status: statusVal as LibraryStatus },
                          snapshot,
                        );
                      } finally {
                        setLibraryPending(false);
                      }
                    }}
                    className={cn(
                      'flex items-center gap-3 rounded-[14px] border px-4 py-3 text-left text-[0.92rem] font-medium transition-all disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed',
                      selected
                        ? 'border-[#a855f7] bg-[#17102b] text-white shadow-[0_0_18px_rgba(192,38,211,0.38)]'
                        : 'border-[rgba(196,181,253,0.12)] bg-[#0f0f18] text-[#f5f3ff] hover:border-[#7c3aed]',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="h-[9px] w-[9px] shrink-0 rounded-full"
                      style={{ backgroundColor: dotColor }}
                    />
                    <span>{getStatusLabel(statusVal)}</span>
                    {selected && (
                      <Check className="ml-auto h-4 w-4 text-[#e879f9]" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-3">
              <Dropdown
                ariaLabel="Your rating"
                disabled={libraryPending}
                value={entry?.rating ? String(entry.rating) : ''}
                onChange={(val) => {
                  if (libraryPending) return;
                  setLibraryPending(true);
                  void updateLibraryEntry(
                    anime.id,
                    {
                      rating: val ? Number(val) : null,
                      status: entry?.status ?? 'watching',
                    },
                    snapshot,
                  ).finally(() => setLibraryPending(false));
                }}
                options={RATING_OPTIONS}
                triggerClassName="h-[50px] w-full rounded-[14px] border-[rgba(196,181,253,0.12)] bg-[#0d0d15] px-4 text-[0.92rem] font-medium"
              />
            </div>

            {isWatchingAiring && (
              <button
                type="button"
                disabled={bellPending}
                onClick={async () => {
                  if (bellPending) return;
                  setBellPending(true);
                  try {
                    await toggleBell(anime.id);
                  } finally {
                    setBellPending(false);
                  }
                }}
                className={cn(
                  'mt-3 flex min-h-11 w-full items-center justify-between gap-2 rounded-[14px] border px-3.5 text-xs font-medium transition-colors disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed',
                  bellOn
                    ? 'border-[#a855f7]/60 bg-[rgba(124,58,237,0.18)] text-[#c4b5fd]'
                    : 'border-[rgba(196,181,253,0.12)] bg-[#0f0f18] text-[#7a76a0] hover:text-[#f5f3ff]',
                )}
              >
                <span className="inline-flex items-center gap-2">
                  {bellPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : bellOn ? (
                    <Bell className="h-4 w-4 fill-current" aria-hidden="true" />
                  ) : (
                    <BellOff className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {bellPending
                      ? 'Saving...'
                      : bellOn
                        ? 'Episode alerts on'
                        : 'Episode alerts muted'}
                  </span>
                </span>
                <span className="text-[11px] opacity-80">{bellOn ? 'On' : 'Off'}</span>
              </button>
            )}
          </section>

          {/* Information */}
          <section className={cardSurfaceClass}>
            <div className="mb-4 flex items-center justify-between gap-2.5">
              <h2 className={headingClass}>Information</h2>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {infoItems.map((item) => (
                <div
                  key={item.label}
                  className="rounded-[14px] border border-[rgba(196,181,253,0.12)] bg-[#0f0f18] px-4 py-3.5 transition-all hover:-translate-y-0.5 hover:border-[rgba(124,58,237,0.5)]"
                >
                  <small className="block text-[0.66rem] uppercase tracking-[0.16em] text-[#7a76a0]">
                    {item.label}
                  </small>
                  <b className="mt-1.5 block truncate text-[0.98rem] font-semibold text-[#f5f3ff]">
                    {item.isStudio ? (
                      <Link
                        href={`/explore?tab=studios&q=${encodeURIComponent(item.value)}`}
                        className="text-[#c4b5fd] hover:underline"
                        title={item.allStudios}
                      >
                        {item.value} →
                      </Link>
                    ) : (
                      item.value
                    )}
                  </b>
                </div>
              ))}
            </div>
          </section>

          {/* Where to watch */}
          {streamingLinks.length > 0 && (
            <section className={cardSurfaceClass}>
              <div className="mb-4 flex items-center justify-between gap-2.5">
                <h2 className={headingClass}>Where to watch</h2>
              </div>
              <div className="divide-y divide-[rgba(196,181,253,0.1)]">
                {streamingLinks.map((link) => (
                  <a
                    key={`${link.name}-${link.url}`}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-10 items-center justify-between py-2 text-xs font-medium text-[#f5f3ff] transition-colors hover:text-[#c4b5fd]"
                  >
                    <span>{link.name}</span>
                    <span className="inline-flex items-center gap-1 text-[#c4b5fd]">
                      Open <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </a>
                ))}
              </div>
            </section>
          )}

          {/* Relations Preview */}
          {anime.relations.length > 0 && (
            <section className={cardSurfaceClass}>
              <div className="mb-4 flex items-center justify-between gap-2.5">
                <h2 className={headingClass}>Relations</h2>
                <button
                  type="button"
                  onClick={() => switchTab('relations')}
                  className="text-[0.84rem] font-semibold text-[#c4b5fd] hover:text-white hover:underline cursor-pointer"
                >
                  View all ({anime.relations.length})
                </button>
              </div>
              <div className="space-y-2.5">
                {anime.relations.slice(0, 4).map((rel) => (
                  <Link
                    key={`${rel.relationType}-${rel.id}`}
                    href={`/anime/${rel.id}`}
                    className="flex items-center gap-3 rounded-[14px] border border-[rgba(196,181,253,0.12)] bg-[#0f0f18] p-2.5 transition-all hover:translate-x-1 hover:border-[rgba(124,58,237,0.5)]"
                  >
                    <div
                      className="relative aspect-[2/3] w-[42px] shrink-0 overflow-hidden bg-[#191927]"
                      style={{
                        clipPath:
                          'polygon(0 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%)',
                      }}
                    >
                      {rel.image && (
                        <Image
                          src={rel.image}
                          alt=""
                          fill
                          unoptimized
                          sizes="42px"
                          className="object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <b className="block truncate text-[0.88rem] font-semibold text-[#f5f3ff]">
                        {rel.title}
                      </b>
                      <span className="mt-1 inline-block rounded-full border border-[rgba(124,58,237,0.36)] bg-[rgba(124,58,237,0.18)] px-2.5 py-0.5 text-[0.66rem] font-semibold tracking-[0.06em] text-[#c4b5fd]">
                        {formatRelationLabel(rel.relationType)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>

      {/* TRAILER LIGHTBOX MODAL */}
      {trailerOpen && youtubeId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${title} trailer`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setTrailerOpen(false);
          }}
          className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,5,10,0.84)] p-5 backdrop-blur-md"
        >
          <div className="relative aspect-video w-full max-w-[900px] overflow-hidden rounded-[20px] border border-[rgba(196,181,253,0.16)] bg-[#0a0a0f] shadow-2xl">
            <button
              type="button"
              aria-label="Close trailer"
              onClick={() => setTrailerOpen(false)}
              className="absolute top-3 right-3 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-[rgba(196,181,253,0.18)] bg-[rgba(19,19,28,0.9)] text-[#f5f3ff] hover:border-[#a855f7] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            <iframe
              title={`${title} trailer`}
              src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </div>
        </div>
      )}
    </div>
  );
}
