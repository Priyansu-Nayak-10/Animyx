'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { AnimeUpdateItem, TopRatedEpisodeItem } from '@/lib/anilist/features';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { PageHero } from '@/components/ui/PageHero';
import { cn } from '@/lib/utils';

type FilterTab = 'all' | 'new' | 'dd' | 'tr';

const TYPE_META: Record<
  AnimeUpdateItem['type'],
  { label: string; color: string; icon: string }
> = {
  new: { label: 'NEW', color: '#c4b5fd', icon: '✦' },
  date: { label: 'DATE CHANGE', color: '#fbbf24', icon: '⇄' },
  delay: { label: 'DELAY', color: '#fb7185', icon: '◷' },
  trailer: { label: 'TRAILER', color: '#e879f9', icon: '▶' },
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

export function UpdatesClient({
  updates,
  topEpisodes,
  serverNowSec,
}: {
  updates: AnimeUpdateItem[];
  topEpisodes: TopRatedEpisodeItem[];
  serverNowSec: number;
}) {
  const { entries, follows } = useLibrary();
  const [filter, setFilter] = useState<FilterTab>('all');
  const [myAnimeOnly, setMyAnimeOnly] = useState(false);

  const filtered = useMemo(() => {
    return updates.filter((u) => {
      if (myAnimeOnly && !entries.has(u.animeId) && !follows.has(u.animeId)) {
        return false;
      }
      if (filter === 'new') return u.type === 'new';
      if (filter === 'dd') return u.type === 'date' || u.type === 'delay';
      if (filter === 'tr') return u.type === 'trailer';
      return true;
    });
  }, [updates, filter, myAnimeOnly, entries, follows]);

  const grouped = useMemo(() => {
    const groups: Array<{ label: string; items: AnimeUpdateItem[] }> = [];
    for (const item of filtered) {
      const label = formatGroupLabel(item.updatedAt, serverNowSec);
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.items.push(item);
      } else {
        groups.push({ label, items: [item] });
      }
    }
    return groups;
  }, [filtered, serverNowSec]);

  const filterButtons: Array<{ key: FilterTab; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'new', label: 'New' },
    { key: 'dd', label: 'Dates & delays' },
    { key: 'tr', label: 'Trailers' },
  ];

  return (
    <div className="space-y-4">
      <div className="theme-anime">
        <PageHero
          title="Updates"
          subtitle="What changed in upcoming and airing anime"
          kanji="新"
          rightSlot={
            <div className="flex items-center gap-2 text-[0.82rem] text-[var(--ax-accent)]">
              <span
                aria-hidden="true"
                className="ax-pulse-dot relative h-2 w-2 rounded-full bg-[#e879f9]"
              />
              <span>Live AniList feed</span>
            </div>
          }
        />

        {/* Filter Tabs + My Anime Toggle */}
        <div className="no-scrollbar mt-4 flex items-center gap-2.5 overflow-x-auto px-0.5 py-1.5">
          <div role="tablist" aria-label="Filter updates" className="flex shrink-0 items-center gap-2.5">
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
                    'shrink-0 rounded-xl border px-[18px] py-[11px] text-[0.9rem] font-medium transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed]',
                    active
                      ? 'border-transparent bg-[image:var(--ax-brand)] text-white shadow-[0_6px_22px_rgba(192,38,211,0.45)]'
                      : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[#b9b5d6] hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)]',
                  )}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          <span className="flex-1" />

          <button
            type="button"
            role="switch"
            aria-checked={myAnimeOnly}
            onClick={() => setMyAnimeOnly((v) => !v)}
            style={
              myAnimeOnly
                ? {
                    background:
                      'linear-gradient(#17102b, #17102b) padding-box, var(--ax-brand) border-box',
                  }
                : undefined
            }
            className={cn(
              'flex shrink-0 items-center gap-2.5 rounded-xl border py-[9px] pr-[14px] pl-4 text-[0.85rem] font-medium transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed]',
              myAnimeOnly
                ? 'border-transparent text-white shadow-[0_0_16px_rgba(192,38,211,0.35)]'
                : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[var(--ax-muted)] hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)]',
            )}
          >
            <span>My anime</span>
            <span
              aria-hidden="true"
              className={cn(
                'relative h-5 w-[34px] rounded-full transition-colors',
                myAnimeOnly ? 'bg-[image:var(--ax-brand)]' : 'bg-[#2a2940]',
              )}
            >
              <span
                className={cn(
                  'absolute top-[3px] h-3.5 w-3.5 rounded-full transition-all',
                  myAnimeOnly ? 'left-[17px] bg-white' : 'left-[3px] bg-[#8f8ab5]',
                )}
              />
            </span>
          </button>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="theme-anime grid grid-cols-1 items-start gap-[22px] lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
        {/* Feed Column */}
        <div>
          {grouped.length === 0 ? (
            <div className="rounded-[22px] border border-[var(--ax-line)] bg-[var(--ax-card)] p-10 text-center text-[0.9rem] text-[var(--ax-muted)]">
              <div className="font-ax-kanji text-[4.4rem] leading-none text-[var(--ax-violet)] opacity-30">
                静
              </div>
              <p className="mt-2">Nothing here right now ✦</p>
            </div>
          ) : (
            grouped.map((grp, gIdx) => (
              <div key={grp.label}>
                <h2
                  className={cn(
                    'mx-1 mb-2.5 font-ax-display text-[1.25rem] tracking-[0.12em] text-[var(--ax-accent)]',
                    gIdx === 0 ? 'mt-1' : 'mt-[22px]',
                  )}
                >
                  {grp.label}
                </h2>

                {grp.items.map((item) => {
                  const meta = TYPE_META[item.type];
                  return (
                    <Link
                      key={item.id}
                      href={`/anime/${item.animeId}`}
                      className="ax-shine group relative mb-3 grid grid-cols-[46px_1fr] items-center gap-3 overflow-hidden rounded-[16px] bg-[#191927] py-3 pr-[18px] pl-[22px] transition-[transform,background-color] duration-200 hover:translate-x-1.5 hover:bg-[#211f35] sm:grid-cols-[54px_1fr_auto] sm:gap-4 motion-reduce:transition-none motion-reduce:hover:translate-x-0"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 left-0 w-1"
                        style={{
                          background: 'linear-gradient(var(--ax-violet), var(--ax-magenta))',
                        }}
                      />

                      <div className="ax-cut-poster relative aspect-[2/3] w-[46px] overflow-hidden bg-[#17102b] sm:w-[54px]">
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
                      </div>

                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold text-[var(--ax-text)] group-hover:text-white">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 text-[0.9rem] text-[#e6e1fa]">{item.headline}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[0.74rem] text-[var(--ax-muted)]">
                          <span
                            className="inline-flex items-center gap-1 rounded-full border px-2 py-[2px] text-[0.66rem] font-semibold tracking-[0.08em]"
                            style={{
                              color: meta.color,
                              borderColor: `${meta.color}66`,
                              backgroundColor: `${meta.color}26`,
                            }}
                          >
                            <span aria-hidden="true">{meta.icon}</span>
                            <span>{meta.label}</span>
                          </span>
                          <span>{item.sourceLabel}</span>
                        </div>
                      </div>

                      <span className="col-start-2 -mt-1 text-[0.78rem] font-medium text-[var(--ax-muted)] tabular-nums sm:col-start-auto sm:mt-0">
                        {formatAge(item.updatedAt, serverNowSec)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Right Sticky Top-Rated Episodes */}
        <aside
          className="rounded-[22px] border border-[var(--ax-line)] p-[22px] lg:sticky lg:top-4"
          style={{
            background:
              'radial-gradient(500px 200px at 10% -10%, rgba(124,58,237,.14), transparent), var(--ax-card)',
          }}
        >
          <h3 className="mb-1.5 text-[1.1rem] font-semibold text-[var(--ax-text)]">
            Top-rated episodes this week
          </h3>

          {topEpisodes.length === 0 ? (
            <p className="py-4 text-xs text-[var(--ax-muted)]">
              No episode scores available right now.
            </p>
          ) : (
            <div>
              {topEpisodes.map((ep, idx) => (
                <Link
                  key={ep.animeId}
                  href={`/anime/${ep.animeId}`}
                  className="ax-shine grid grid-cols-[34px_1fr_auto] items-center gap-2.5 rounded-xl border-t border-[var(--ax-line)] px-1.5 py-3 transition-colors hover:bg-[rgba(124,58,237,0.1)]"
                >
                  <span
                    className={cn(
                      'font-ax-display text-[1.7rem] leading-none',
                      idx < 3
                        ? 'bg-[image:var(--ax-brand)] bg-clip-text text-transparent'
                        : 'text-[#6d5fb0]',
                    )}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <b className="block truncate text-[0.92rem] font-semibold text-[var(--ax-text)]">
                      {ep.title}
                    </b>
                    <small className="text-[0.74rem] text-[var(--ax-muted)]">
                      Episode {ep.episode}
                    </small>
                  </div>
                  <span className="text-[0.9rem] font-semibold text-[var(--ax-text)] tabular-nums">
                    <u className="text-[#fbbf24] no-underline">★</u> {ep.ratingOutOf5.toFixed(1)}
                  </span>
                </Link>
              ))}
            </div>
          )}

          <p className="mt-2 text-[0.74rem] text-[var(--ax-muted)]">
            Ratings from AniList, converted to a 5-point scale
          </p>
        </aside>
      </div>
    </div>
  );
}
