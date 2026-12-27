'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ExternalLink,
  LayoutGrid,
  LayoutList,
  Play,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { AnimeUpdateItem, TopRatedEpisodeItem } from '@/lib/anilist/features';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';
import { useToast } from '@/components/ui/Toast';
import { PageHero } from '@/components/ui/PageHero';
import { cn } from '@/lib/utils';

const VISIBLE_CARD_COUNT = 5;

type FilterTab = 'all' | 'new' | 'dd' | 'tr';
type ViewMode = 'list' | 'grid';

const TYPE_META: Record<
  AnimeUpdateItem['type'],
  {
    label: string;
    color: string;
    icon: string;
    barClass: string;
    pillClass: string;
  }
> = {
  new: {
    label: 'NEW',
    color: '#34d399',
    icon: '✦',
    barClass: 'bg-gradient-to-b from-cyan-400 to-emerald-400',
    pillClass: 'border-cyan-400/40 bg-emerald-500/15 text-emerald-300',
  },
  date: {
    label: 'DATE CHANGE',
    color: '#fbbf24',
    icon: '⇄',
    barClass: 'bg-amber-400',
    pillClass: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  },
  delay: {
    label: 'DELAY',
    color: '#fb7185',
    icon: '◷',
    barClass: 'bg-rose-400',
    pillClass: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
  },
  trailer: {
    label: 'TRAILER',
    color: '#e879f9',
    icon: '▶',
    barClass: 'bg-gradient-to-b from-[#A855F7] to-[#D946EF]',
    pillClass: 'border-fuchsia-400/40 bg-purple-500/20 text-fuchsia-200',
  },
};

function formatGroupLabel(updatedAtSec: number, nowSec: number): string {
  const diffSec = Math.max(0, nowSec - updatedAtSec);
  if (diffSec < 86400) return 'Today';
  if (diffSec < 2 * 86400) return 'Yesterday';
  return 'Earlier this week';
}

function formatAge(updatedAtSec: number, nowSec: number): string {
  const diffSec = Math.max(0, nowSec - updatedAtSec);
  if (diffSec < 60) return 'now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

function formatMediaType(format?: string | null): string | null {
  if (!format) return null;
  return format.replace(/_/g, ' ');
}

function formatSyncedLabel(
  fromCache: boolean,
  updatedAt: string | null,
  nowSec: number,
  justRefreshed: boolean,
): string {
  if (justRefreshed) return 'Just synced';
  if (fromCache && updatedAt) {
    const ts = Math.floor(new Date(updatedAt).getTime() / 1000);
    if (Number.isFinite(ts) && ts > 0) {
      const age = formatAge(ts, nowSec);
      return age === 'now' ? 'Synced just now' : `Last synced ${age} ago`;
    }
  }
  return 'Synced just now';
}

function getTrailerEmbedUrl(trailer?: { id: string; site?: string | null } | null): string | null {
  if (!trailer?.id) return null;
  const site = (trailer.site || 'youtube').toLowerCase();
  if (site === 'youtube') {
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailer.id)}?autoplay=1&rel=0`;
  }
  if (site === 'dailymotion') {
    return `https://www.dailymotion.com/embed/video/${encodeURIComponent(trailer.id)}?autoplay=1`;
  }
  return null;
}

export function UpdatesClient({
  updates,
  topEpisodes,
  serverNowSec,
  fromCache = false,
  updatedAt = null,
}: {
  updates: AnimeUpdateItem[];
  topEpisodes: TopRatedEpisodeItem[];
  serverNowSec: number;
  fromCache?: boolean;
  updatedAt?: string | null;
}) {
  const router = useRouter();
  const { entries, follows, toggleFollow } = useLibrary();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [myAnimeOnly, setMyAnimeOnly] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [modalItem, setModalItem] = useState<AnimeUpdateItem | null>(null);
  const [playingTrailer, setPlayingTrailer] = useState(false);
  const previewDialogRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(Boolean(modalItem), previewDialogRef, () => {
    setModalItem(null);
    setPlayingTrailer(false);
  });
  const [pendingTrackIds, setPendingTrackIds] = useState<Set<number>>(new Set());
  const [justRefreshed, setJustRefreshed] = useState(false);
  const [isRefreshing, startRefresh] = useTransition();
  const [isDesktop, setIsDesktop] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const [desktopMaxHeight, setDesktopMaxHeight] = useState<number | null>(null);
  const feedScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!modalItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalItem(null);
        setPlayingTrailer(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalItem]);

  const baseForCounts = useMemo(() => {
    if (!myAnimeOnly) return updates;
    return updates.filter((u) => entries.has(u.animeId) || follows.has(u.animeId));
  }, [updates, myAnimeOnly, entries, follows]);

  const counts = useMemo(() => {
    return {
      all: baseForCounts.length,
      new: baseForCounts.filter((u) => u.type === 'new').length,
      dd: baseForCounts.filter((u) => u.type === 'date' || u.type === 'delay').length,
      tr: baseForCounts.filter((u) => u.type === 'trailer').length,
    };
  }, [baseForCounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return updates.filter((u) => {
      if (myAnimeOnly && !entries.has(u.animeId) && !follows.has(u.animeId)) {
        return false;
      }
      if (filter === 'new' && u.type !== 'new') return false;
      if (filter === 'dd' && u.type !== 'date' && u.type !== 'delay') return false;
      if (filter === 'tr' && u.type !== 'trailer') return false;
      if (
        q &&
        !u.title.toLowerCase().includes(q) &&
        !u.headline.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [updates, filter, myAnimeOnly, search, entries, follows]);

  const visibleUpdates = useMemo(() => {
    if (isDesktop || mobileExpanded) return filtered;
    return filtered.slice(0, VISIBLE_CARD_COUNT);
  }, [filtered, isDesktop, mobileExpanded]);

  const grouped = useMemo(() => {
    const groups: Array<{ label: string; items: AnimeUpdateItem[] }> = [];
    for (const item of visibleUpdates) {
      const label = formatGroupLabel(item.updatedAt, serverNowSec);
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.items.push(item);
      } else {
        groups.push({ label, items: [item] });
      }
    }
    return groups;
  }, [visibleUpdates, serverNowSec]);

  const updateScrollFades = useCallback(() => {
    const el = feedScrollRef.current;
    if (!el || !isDesktop) {
      setCanScrollUp(false);
      setCanScrollDown(false);
      return;
    }
    const hasOverflow = el.scrollHeight - el.clientHeight > 4;
    if (!hasOverflow) {
      setCanScrollUp(false);
      setCanScrollDown(false);
      return;
    }
    setCanScrollUp(el.scrollTop > 4);
    setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  }, [isDesktop]);

  const measureDesktopHeight = useCallback(() => {
    const el = feedScrollRef.current;
    if (!el || !isDesktop || filtered.length <= VISIBLE_CARD_COUNT) {
      setDesktopMaxHeight(null);
      return;
    }
    const articles = el.querySelectorAll('article');
    const fifth = articles[VISIBLE_CARD_COUNT - 1];
    if (!fifth) {
      setDesktopMaxHeight(null);
      return;
    }
    const containerRect = el.getBoundingClientRect();
    const fifthRect = fifth.getBoundingClientRect();
    const height = Math.ceil(fifthRect.bottom - containerRect.top + el.scrollTop + 4);
    if (height > 0) {
      setDesktopMaxHeight(height);
    }
  }, [isDesktop, filtered.length]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      measureDesktopHeight();
      updateScrollFades();
    });
    const onResize = () => {
      measureDesktopHeight();
      updateScrollFades();
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('resize', onResize);
    };
  }, [grouped, viewMode, measureDesktopHeight, updateScrollFades]);

  const pulseBreakdown = useMemo(() => {
    const total = updates.length;
    const trailers = updates.filter((u) => u.type === 'trailer').length;
    const fresh = updates.filter((u) => u.type === 'new').length;
    const dates = updates.filter((u) => u.type === 'date').length;
    const delays = updates.filter((u) => u.type === 'delay').length;
    const rows = [
      {
        label: 'Trailers',
        count: trailers,
        barClass: 'from-[#A855F7] to-[#D946EF]',
        textClass: 'text-fuchsia-300',
      },
      {
        label: 'New listings',
        count: fresh,
        barClass: 'from-cyan-400 to-emerald-400',
        textClass: 'text-emerald-300',
      },
      {
        label: 'Date changes',
        count: dates,
        barClass: 'from-amber-400 to-orange-500',
        textClass: 'text-amber-300',
      },
    ];
    if (delays > 0) {
      rows.push({
        label: 'Delays',
        count: delays,
        barClass: 'from-rose-400 to-pink-500',
        textClass: 'text-rose-300',
      });
    }
    return { total, rows };
  }, [updates]);

  const filterButtons: Array<{ key: FilterTab; label: string; count: number }> = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'new', label: 'New', count: counts.new },
    { key: 'dd', label: 'Dates & delays', count: counts.dd },
    { key: 'tr', label: 'Trailers', count: counts.tr },
  ];

  const hasActiveFilters = filter !== 'all' || myAnimeOnly || search.trim().length > 0;

  function resetFilters() {
    setFilter('all');
    setSearch('');
    setMyAnimeOnly(false);
  }

  function handleRefresh() {
    startRefresh(() => {
      router.refresh();
      setJustRefreshed(true);
      showToast('AniList feed refreshed', 'info');
    });
  }

  async function handleToggleTrack(item: AnimeUpdateItem) {
    if (entries.has(item.animeId)) {
      showToast(`"${item.title}" is already in your library`, 'info');
      return;
    }
    if (pendingTrackIds.has(item.animeId)) return;
    setPendingTrackIds((prev) => new Set(prev).add(item.animeId));
    try {
      await toggleFollow(item.animeId, {
        title: item.title,
        image_url: item.image,
        format: item.format ?? null,
      });
    } finally {
      setPendingTrackIds((prev) => {
        const next = new Set(prev);
        next.delete(item.animeId);
        return next;
      });
    }
  }

  function openModal(item: AnimeUpdateItem) {
    setModalItem(item);
    setPlayingTrailer(false);
  }

  function closeModal() {
    setModalItem(null);
    setPlayingTrailer(false);
  }

  const syncedText = formatSyncedLabel(fromCache, updatedAt, serverNowSec, justRefreshed);
  const modalTrailerUrl = modalItem ? getTrailerEmbedUrl(modalItem.trailer) : null;
  const modalInLibrary = modalItem ? entries.has(modalItem.animeId) : false;
  const modalFollowed = modalItem ? follows.has(modalItem.animeId) : false;
  const modalPending = modalItem ? pendingTrackIds.has(modalItem.animeId) : false;

  return (
    <div className="space-y-5">
      <div className="theme-anime">
        <PageHero
          title="Updates"
          subtitle="What changed in upcoming and airing anime"
          kanji="新"
          rightSlot={
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-fuchsia-400/30 bg-[#0D0A18]/85 px-3 py-1.5 text-xs font-medium text-fuchsia-100 backdrop-blur-md">
                <span
                  aria-hidden="true"
                  className="ax-pulse-dot relative h-2 w-2 rounded-full bg-[#e879f9]"
                />
                <span>Live AniList feed</span>
              </div>

              <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/20 bg-[#0D0A18]/80 px-3 py-1.5 font-mono text-[11px] text-slate-300">
                <span>{syncedText}</span>
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={isRefreshing}
                  title="Refresh AniList feed"
                  aria-label="Refresh AniList feed"
                  className="relative flex h-5 w-5 items-center justify-center rounded-full text-[#C084FC] transition-colors hover:bg-purple-500/25 hover:text-white disabled:opacity-50 cursor-pointer after:absolute after:-inset-3 after:content-['']"
                >
                  <RefreshCw
                    className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')}
                  />
                </button>
              </div>
            </div>
          }
        />

        {/* Sticky Filter & Control Bar */}
        <section
          aria-label="Filter updates"
          className="sticky top-3 z-20 mt-4 rounded-2xl border border-purple-400/15 bg-[#110D1E]/90 px-3.5 py-3 shadow-[0_12px_30px_-8px_rgba(0,0,0,0.85)] backdrop-blur-xl"
        >
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            {/* Category Filter Pills with Live Counts */}
            <div
              role="tablist"
              aria-label="Filter updates by type"
              className="no-scrollbar flex items-center gap-2 overflow-x-auto py-0.5"
            >
              {filterButtons.map((btn) => {
                const active = filter === btn.key;
                return (
                  <button
                    key={btn.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(btn.key)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs whitespace-nowrap transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed]',
                      active
                        ? 'border-purple-300/50 bg-gradient-to-r from-[#A855F7] to-[#D946EF] font-semibold text-white shadow-[0_0_20px_rgba(168,85,247,0.4)]'
                        : 'border-purple-400/20 bg-[#08060F]/80 font-medium text-slate-300 hover:bg-[#1A1430] hover:text-white',
                    )}
                  >
                    <span>{btn.label}</span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none',
                        active
                          ? 'bg-black/25 text-white'
                          : 'bg-white/10 text-slate-300',
                      )}
                    >
                      {btn.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Right Controls: Search + View Mode Toggle + My Anime Switch */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-52 sm:flex-none">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter updates..."
                  aria-label="Filter updates by title or summary"
                  className="h-9 w-full rounded-xl border border-purple-400/20 bg-[#08060F]/90 pr-7 pl-8 text-xs text-white placeholder-slate-400 transition-colors focus:border-purple-400/65 focus-visible:outline-2 focus-visible:outline-purple-400"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label="View mode"
                className="inline-flex items-center rounded-xl border border-purple-400/20 bg-[#08060F]/90 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="List view"
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-lg border transition-all cursor-pointer',
                    viewMode === 'list'
                      ? 'border-purple-400/40 bg-purple-600/35 text-white'
                      : 'border-transparent text-slate-400 hover:text-white',
                  )}
                >
                  <LayoutList className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="2-Column Grid view"
                  aria-label="2-Column Grid view"
                  aria-pressed={viewMode === 'grid'}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-lg border transition-all cursor-pointer',
                    viewMode === 'grid'
                      ? 'border-purple-400/40 bg-purple-600/35 text-white'
                      : 'border-transparent text-slate-400 hover:text-white',
                  )}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={myAnimeOnly}
                onClick={() => setMyAnimeOnly((v) => !v)}
                className={cn(
                  'inline-flex h-9 items-center gap-2.5 rounded-xl border px-3.5 text-xs font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed]',
                  myAnimeOnly
                    ? 'border-purple-400/50 bg-[#17102b] text-white shadow-[0_0_16px_rgba(192,38,211,0.3)]'
                    : 'border-purple-400/20 bg-[#08060F]/90 text-slate-300 hover:bg-[#17122B] hover:text-white',
                )}
              >
                <span>My anime</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'relative h-[18px] w-8 rounded-full p-0.5 transition-colors',
                    myAnimeOnly
                      ? 'bg-gradient-to-r from-[#A855F7] to-[#D946EF] shadow-[0_0_12px_rgba(168,85,247,0.5)]'
                      : 'bg-slate-700',
                  )}
                >
                  <span
                    className={cn(
                      'block h-3.5 w-3.5 rounded-full transition-transform',
                      myAnimeOnly
                        ? 'translate-x-3.5 bg-white'
                        : 'translate-x-0 bg-slate-300',
                    )}
                  />
                </span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Main Split Grid */}
      <div className="theme-anime grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,350px)]">
        {/* Feed Column */}
        <div className="min-w-0 space-y-6">
          {grouped.length === 0 ? (
            <div className="rounded-2xl border border-[var(--ax-line)] bg-[var(--ax-card)] p-10 text-center text-sm text-[var(--ax-muted)]">
              <div className="font-ax-kanji text-[4.4rem] leading-none text-[var(--ax-violet)] opacity-30">
                静
              </div>
              <p className="mt-2 font-medium text-white">Nothing here right now ✦</p>
              {hasActiveFilters && (
                <>
                  <p className="mt-1 text-xs text-slate-400">
                    Try clearing your search or adjusting your active filters.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-4 rounded-full border border-purple-400/40 bg-purple-600/30 px-4 py-1.5 text-xs font-semibold text-purple-200 transition hover:bg-purple-600/50 cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative">
                <div
                  ref={feedScrollRef}
                  onScroll={updateScrollFades}
                  style={
                    isDesktop && desktopMaxHeight
                      ? { maxHeight: `${desktopMaxHeight}px` }
                      : undefined
                  }
                  className={cn(
                    'ax-schedule-scroll space-y-6',
                    filtered.length > VISIBLE_CARD_COUNT &&
                      'lg:overflow-y-auto lg:pr-2',
                    filtered.length > VISIBLE_CARD_COUNT &&
                      !desktopMaxHeight &&
                      'lg:max-h-[680px]',
                  )}
                >
                  {grouped.map((grp) => (
              <section key={grp.label} className="space-y-3">
                {/* Group Header: Label + Count Pill + Gradient Hairline */}
                <div className="flex items-center gap-3">
                  <h2 className="shrink-0 font-mono text-xs font-bold tracking-[0.2em] text-white uppercase">
                    {grp.label}
                  </h2>
                  <span className="shrink-0 rounded-md border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#C084FC]">
                    {grp.items.length} {grp.items.length === 1 ? 'update' : 'updates'}
                  </span>
                  <div className="h-px flex-1 bg-gradient-to-r from-purple-400/35 via-fuchsia-500/15 to-transparent" />
                </div>

                {/* Cards Container (List or 2-Col Grid) */}
                <div
                  className={cn(
                    viewMode === 'grid'
                      ? 'grid grid-cols-1 gap-3.5 md:grid-cols-2'
                      : 'flex flex-col gap-3',
                  )}
                >
                  {grp.items.map((item) => {
                    const meta = TYPE_META[item.type];
                    const formatLabel = formatMediaType(item.format);
                    const inLibrary = entries.has(item.animeId);
                    const isFollowed = follows.has(item.animeId);
                    const isTracking = inLibrary || isFollowed;
                    const isPending = pendingTrackIds.has(item.animeId);
                    const isGrid = viewMode === 'grid';

                    return (
                      <article
                        key={item.id}
                        className={cn(
                          'ax-shine group relative flex overflow-hidden rounded-2xl border border-purple-300/10 bg-gradient-to-br from-[#151026] to-[#110D1E] p-3.5 shadow-[0_12px_28px_-10px_rgba(3,2,10,0.8)] transition-all duration-200 hover:-translate-y-0.5 hover:border-purple-400/40 hover:from-[#1A1430] hover:to-[#140F24] hover:shadow-[0_18px_36px_-10px_rgba(3,2,10,0.9),0_0_22px_rgba(168,85,247,0.14)] sm:p-4 motion-reduce:transition-none motion-reduce:hover:translate-y-0',
                          isGrid
                            ? 'flex-col justify-between gap-3.5'
                            : 'flex-col justify-between gap-3.5 sm:flex-row sm:items-center sm:gap-4',
                        )}
                      >
                        {/* Color-coded left accent bar */}
                        <span
                          aria-hidden="true"
                          className={cn(
                            'absolute top-3 bottom-3 left-0 w-[3.5px] rounded-r-full',
                            meta.barClass,
                          )}
                        />

                        {/* Left: Poster + Metadata */}
                        <div className="flex min-w-0 flex-1 items-start gap-3.5 pl-1.5 sm:items-center">
                          <button
                            type="button"
                            onClick={() => openModal(item)}
                            aria-label={`Preview ${item.title}`}
                            className="ax-cut-poster relative aspect-[2/3] w-12 shrink-0 overflow-hidden bg-[#17102b] shadow-lg transition-transform group-hover:scale-[1.03] sm:w-[54px] cursor-pointer"
                          >
                            {item.image ? (
                              <Image
                                src={item.image}
                                alt=""
                                fill
                                unoptimized
                                sizes="54px"
                                className="object-cover"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center font-ax-display text-lg text-white/40">
                                {item.title.slice(0, 1)}
                              </span>
                            )}
                          </button>

                          <div className="min-w-0 flex-1 space-y-1.5">
                            <h3
                              title={item.title}
                              className="truncate text-sm font-bold text-white transition-colors group-hover:text-[#C084FC] sm:text-[15.5px]"
                            >
                              <Link
                                href={`/anime/${item.animeId}`}
                                className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed]"
                              >
                                {item.title}
                              </Link>
                            </h3>

                            <p className="truncate text-xs text-slate-300/85">
                              {item.headline}
                            </p>

                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase',
                                  meta.pillClass,
                                )}
                              >
                                <span aria-hidden="true">{meta.icon}</span>
                                <span>{meta.label}</span>
                              </span>

                              {formatLabel && (
                                <span className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-300">
                                  {formatLabel}
                                </span>
                              )}

                              <span className="hidden text-[11px] text-slate-500 sm:inline">
                                {item.sourceLabel}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Right Action Cluster */}
                        <div
                          className={cn(
                            'flex shrink-0 items-center justify-between gap-2 pl-1.5 sm:pl-0',
                            isGrid
                              ? 'border-t border-purple-400/10 pt-2.5'
                              : 'sm:flex-col sm:items-end sm:justify-between',
                          )}
                        >
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {formatAge(item.updatedAt, serverNowSec)}
                          </span>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => void handleToggleTrack(item)}
                              className={cn(
                                'rounded-lg border px-2.5 py-1.5 font-mono text-[10.5px] font-bold transition-all cursor-pointer disabled:opacity-50',
                                isTracking
                                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                                  : 'border-purple-400/25 bg-[#08060F]/80 text-slate-300 hover:border-purple-400/55 hover:bg-purple-500/20 hover:text-white',
                              )}
                            >
                              {inLibrary
                                ? '✓ In Library'
                                : isFollowed
                                  ? '✓ Tracking'
                                  : '+ Track'}
                            </button>

                            <button
                              type="button"
                              onClick={() => openModal(item)}
                              className="rounded-lg border border-purple-400/25 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-white transition-all hover:border-purple-300/55 hover:bg-purple-500/25 cursor-pointer"
                            >
                              {item.type === 'trailer' ? 'Watch PV' : 'Details'}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
                </div>

                {canScrollUp && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 right-2 left-0 hidden h-8 bg-gradient-to-b from-[#0b0b12] to-transparent lg:block"
                  />
                )}
                {canScrollDown && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2 bottom-0 left-0 hidden h-10 bg-gradient-to-t from-[#0b0b12] to-transparent lg:block"
                  />
                )}
              </div>

              {!isDesktop && filtered.length > VISIBLE_CARD_COUNT && (
                <div className="flex justify-center pt-1 lg:hidden">
                  <button
                    type="button"
                    onClick={() => setMobileExpanded((v) => !v)}
                    className="rounded-full border border-purple-400/30 bg-[#151026] px-5 py-2 text-xs font-semibold text-purple-200 transition hover:border-purple-300/60 hover:bg-[#1D1633] hover:text-white cursor-pointer"
                  >
                    {mobileExpanded
                      ? 'Show less'
                      : `Show all ${filtered.length} updates`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Sticky Sidebar */}
        <aside className="w-full shrink-0 space-y-5 self-start lg:sticky lg:top-[84px]">
          {/* Top-rated episodes this week */}
          <section
            className="space-y-4 rounded-2xl border border-purple-300/15 p-5 shadow-[0_18px_40px_-12px_rgba(3,2,10,0.82)]"
            style={{
              background:
                'radial-gradient(500px 200px at 10% -10%, rgba(124,58,237,.14), transparent), linear-gradient(180deg, rgba(21, 16, 38, 0.9) 0%, rgba(17, 13, 30, 0.95) 100%)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-white">
                Top-rated episodes this week
              </h3>
              <span className="rounded border border-amber-400/30 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                TOP 5
              </span>
            </div>

            {topEpisodes.length === 0 ? (
              <p className="py-4 text-xs text-[var(--ax-muted)]">
                No episode scores available right now.
              </p>
            ) : (
              <div className="space-y-2.5">
                {topEpisodes.map((ep, idx) => {
                  const pct = Math.min(100, Math.max(0, Math.round((ep.ratingOutOf5 / 5) * 100)));
                  return (
                    <Link
                      key={ep.animeId}
                      href={`/anime/${ep.animeId}`}
                      className="ax-shine group block space-y-1.5 rounded-xl border border-transparent bg-[#0C0917]/75 p-2.5 transition-all hover:border-purple-400/30 hover:bg-[#19132E]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={cn(
                              'w-5 shrink-0 text-center font-ax-display text-lg leading-none font-bold',
                              idx < 3
                                ? 'bg-gradient-to-b from-[#C084FC] to-[#A855F7] bg-clip-text text-transparent'
                                : 'text-[#6d5fb0]',
                            )}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-white transition-colors group-hover:text-[#C084FC] sm:text-[13px]">
                              {ep.title}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">
                              Episode {ep.episode}
                            </div>
                          </div>
                        </div>

                        <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-bold text-amber-400 tabular-nums">
                          <span aria-hidden="true">★</span>
                          <span>{ep.ratingOutOf5.toFixed(1)}</span>
                        </span>
                      </div>

                      <div className="ml-8 h-1 overflow-hidden rounded-full bg-white/[0.07]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#A855F7] to-amber-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}

            <p className="border-t border-purple-400/10 pt-2 text-[11px] text-slate-400">
              Ratings from AniList, converted to a 5-point scale
            </p>
          </section>

          {/* Today's Pulse Telemetry Card */}
          <section className="space-y-4 rounded-2xl border border-purple-300/15 bg-gradient-to-b from-[#151026]/90 to-[#110D1E]/95 p-5 shadow-[0_18px_40px_-12px_rgba(3,2,10,0.82)]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold tracking-wider text-slate-200 uppercase">
                Feed Pulse
              </h3>
              <span className="font-mono text-xs font-bold text-[#C084FC]">
                {pulseBreakdown.total} total
              </span>
            </div>

            <div className="space-y-3">
              {pulseBreakdown.rows.map((row) => {
                const pct =
                  pulseBreakdown.total > 0
                    ? Math.round((row.count / pulseBreakdown.total) * 100)
                    : 0;
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-300">{row.label}</span>
                      <span className={cn('font-mono font-bold', row.textClass)}>
                        {row.count}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#08060F]">
                      <div
                        className={cn(
                          'h-full rounded-full bg-gradient-to-r transition-all duration-500',
                          row.barClass,
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>

      {/* Interactive Preview / Trailer Modal */}
      {modalItem && (
        <div
          ref={previewDialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="updates-preview-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={closeModal}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />

          <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-purple-400/30 bg-[#151026] shadow-[0_28px_70px_rgba(0,0,0,0.92)]">
            {/* Media / Trailer Header */}
            <div className="relative flex h-52 w-full items-center justify-center overflow-hidden bg-[#0B0816]">
              {playingTrailer && modalTrailerUrl ? (
                <iframe
                  src={modalTrailerUrl}
                  title={`${modalItem.title} trailer`}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              ) : (
                <>
                  {modalItem.image ? (
                    <Image
                      src={modalItem.image}
                      alt=""
                      fill
                      unoptimized
                      sizes="512px"
                      className="object-cover opacity-55"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#151026] via-[#151026]/40 to-transparent" />

                  {modalTrailerUrl ? (
                    <button
                      type="button"
                      onClick={() => setPlayingTrailer(true)}
                      aria-label="Play PV trailer"
                      className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full border border-white/30 bg-black/60 text-white shadow-2xl backdrop-blur-md transition-all duration-200 hover:scale-[1.03] hover:bg-purple-600/80 motion-reduce:transition-none motion-reduce:transform-none cursor-pointer"
                    >
                      <Play className="ml-0.5 h-6 w-6 fill-current" />
                    </button>
                  ) : (
                    <span className="relative z-10 font-ax-display text-3xl font-bold text-white/85 drop-shadow-xl">
                      {modalItem.title.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={closeModal}
                aria-label="Close preview modal"
                className="absolute top-3 right-3 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md transition hover:bg-black/85 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase',
                      TYPE_META[modalItem.type].pillClass,
                    )}
                  >
                    <span aria-hidden="true">{TYPE_META[modalItem.type].icon}</span>
                    <span>{TYPE_META[modalItem.type].label}</span>
                  </span>

                  {formatMediaType(modalItem.format) && (
                    <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-200">
                      {formatMediaType(modalItem.format)}
                    </span>
                  )}
                </div>

                <span className="shrink-0 font-mono text-xs text-slate-400">
                  {formatAge(modalItem.updatedAt, serverNowSec)} ago
                </span>
              </div>

              <div>
                <h3
                  id="updates-preview-modal-title"
                  className="text-xl leading-snug font-bold text-white"
                >
                  {modalItem.title}
                </h3>
                <p className="mt-1 text-sm text-slate-300">{modalItem.headline}</p>
              </div>

              <p className="rounded-xl border border-purple-400/15 bg-[#0B0816] p-3.5 text-xs leading-relaxed text-slate-400">
                Synced from AniList ({modalItem.sourceLabel}). Track this title to follow
                upcoming episode schedules, trailers, and release updates.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={modalPending}
                  onClick={() => void handleToggleTrack(modalItem)}
                  className={cn(
                    'flex-1 rounded-xl px-4 py-2.5 text-sm font-bold transition-all cursor-pointer disabled:opacity-50',
                    modalInLibrary || modalFollowed
                      ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                      : 'bg-gradient-to-r from-[#A855F7] to-[#D946EF] text-white shadow-[0_0_20px_rgba(168,85,247,0.4)] hover:from-[#C084FC] hover:to-[#E879F9]',
                  )}
                >
                  {modalInLibrary
                    ? '✓ In Your Library'
                    : modalFollowed
                      ? '✓ Tracking'
                      : '+ Track Anime'}
                </button>

                <Link
                  href={`/anime/${modalItem.animeId}`}
                  onClick={closeModal}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/25 bg-[#0D0A18] px-4 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-[#1B1530]"
                >
                  <span>Full Page</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
