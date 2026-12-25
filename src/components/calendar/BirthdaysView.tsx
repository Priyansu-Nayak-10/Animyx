'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CharacterBirthdayItem } from '@/lib/anilist/features';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { cn } from '@/lib/utils';

const MONTHS = [
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER',
];
const DAYS_SHORT = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const WEEKDAY_HEADERS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg,#7c3aed,#c026d3)',
  'linear-gradient(135deg,#6366f1,#a855f7)',
  'linear-gradient(135deg,#c026d3,#fb7185)',
  'linear-gradient(135deg,#0d9488,#7c3aed)',
  'linear-gradient(135deg,#be123c,#7c3aed)',
  'linear-gradient(135deg,#2563eb,#c026d3)',
];

function formatFavs(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function BirthdaysView({
  birthdays,
  followingOnly,
  initialNowMs,
}: {
  birthdays: CharacterBirthdayItem[];
  followingOnly: boolean;
  initialNowMs: number;
}) {
  const { entries } = useLibrary();

  const listRef = useRef<HTMLDivElement>(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);

  const today = useMemo(() => new Date(initialNowMs), [initialNowMs]);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0-indexed
  const [selectedDay, setSelectedDay] = useState({
    year: today.getFullYear(),
    month: today.getMonth(),
    day: today.getDate(),
  });

  const filteredBirthdays = useMemo(() => {
    if (!followingOnly) return birthdays;
    return birthdays.filter((b) => b.mediaId !== null && entries.has(b.mediaId));
  }, [birthdays, followingOnly, entries]);

  // Index by `${month}-${day}` (1-indexed month)
  const byMonthDay = useMemo(() => {
    const map = new Map<string, CharacterBirthdayItem[]>();
    for (const item of filteredBirthdays) {
      const key = `${item.month}-${item.day}`;
      const arr = map.get(key) ?? [];
      arr.push(item);
      map.set(key, arr);
    }
    return map;
  }, [filteredBirthdays]);

  const firstWeekdayMon = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const selectedList = byMonthDay.get(`${selectedDay.month + 1}-${selectedDay.day}`) ?? [];
  const selectedDateObj = new Date(selectedDay.year, selectedDay.month, selectedDay.day);
  const isSelectedToday =
    selectedDay.year === today.getFullYear() &&
    selectedDay.month === today.getMonth() &&
    selectedDay.day === today.getDate();

  const updateScrollHint = useCallback(() => {
    const el = listRef.current;
    if (!el) {
      setHasMoreBelow(false);
      return;
    }
    setHasMoreBelow(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = 0;
    const id = window.setTimeout(updateScrollHint, 0);
    return () => window.clearTimeout(id);
  }, [selectedDay.year, selectedDay.month, selectedDay.day, followingOnly, selectedList.length, updateScrollHint]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDay({
      year: today.getFullYear(),
      month: today.getMonth(),
      day: today.getDate(),
    });
  };

  return (
    <div className="theme-anime grid grid-cols-1 items-start gap-[18px] lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
      {/* Left Month Calendar Card */}
      <section
        className="rounded-[22px] border border-[var(--ax-line)] p-4 sm:p-[22px]"
        style={{
          background:
            'radial-gradient(500px 200px at 10% -10%, rgba(124,58,237,.14), transparent), var(--ax-card)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-ax-display ax-title-gradient m-0 text-[2rem] leading-none tracking-[0.05em]">
              Character Birthdays{' '}
              <span
                aria-hidden="true"
                className="align-[0.25em] text-[1.1rem] [webkit-text-fill-color:#e879f9] text-[#e879f9]"
              >
                ✦
              </span>
            </h2>
            <p className="mt-1.5 text-[0.8rem] text-[var(--ax-muted)]">
              Characters with a listed birthday only
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--ax-line)] bg-[#0d0d15]/80 text-[var(--ax-accent)] transition-colors hover:border-[var(--ax-violet)] hover:bg-[rgba(124,58,237,0.28)] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-[96px] text-center font-ax-display text-base tracking-[0.08em] text-[var(--ax-accent)] sm:min-w-[150px] sm:text-[1.2rem] sm:tracking-[0.1em]">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--ax-line)] bg-[#0d0d15]/80 text-[var(--ax-accent)] transition-colors hover:border-[var(--ax-violet)] hover:bg-[rgba(124,58,237,0.28)] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="h-9 rounded-full bg-[image:var(--ax-brand)] px-3 text-xs font-semibold text-white shadow-[0_4px_16px_rgba(192,38,211,0.45)] transition-opacity hover:opacity-95 cursor-pointer sm:px-4"
            >
              Today
            </button>
          </div>
        </div>

        <div className="mt-[18px] grid grid-cols-7 gap-1 text-center text-[0.66rem] tracking-[0.12em] text-[var(--ax-muted)] sm:gap-2 sm:tracking-[0.16em]">
          {WEEKDAY_HEADERS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-7 gap-1 sm:gap-2">
          {Array.from({ length: firstWeekdayMon }).map((_, i) => (
            <div key={`empty-${i}`} aria-hidden="true" className="invisible min-h-[46px] sm:min-h-[86px]" />
          ))}

          {Array.from({ length: daysInMonth }, (_, idx) => {
            const d = idx + 1;
            const list = byMonthDay.get(`${viewMonth + 1}-${d}`) ?? [];
            const isToday =
              viewYear === today.getFullYear() &&
              viewMonth === today.getMonth() &&
              d === today.getDate();
            const isSelected =
              viewYear === selectedDay.year &&
              viewMonth === selectedDay.month &&
              d === selectedDay.day;

            return (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDay({ year: viewYear, month: viewMonth, day: d })}
                aria-label={`${d} ${MONTHS[viewMonth]}, ${list.length} birthdays`}
                aria-pressed={isSelected}
                style={
                  isSelected && !isToday
                    ? {
                        background:
                          'linear-gradient(#17102b, #17102b) padding-box, var(--ax-brand) border-box',
                      }
                    : undefined
                }
                className={cn(
                  'relative flex min-h-[46px] flex-col justify-between rounded-[12px] border p-1 text-left transition-all duration-200 cursor-pointer sm:min-h-[86px] sm:rounded-[14px] sm:p-[9px] motion-reduce:transition-none',
                  isToday
                    ? 'border-transparent bg-[image:var(--ax-brand)] shadow-[0_8px_22px_rgba(192,38,211,0.5)]'
                    : isSelected
                      ? 'border-transparent shadow-[0_0_18px_rgba(192,38,211,0.4)]'
                      : 'border-[var(--ax-line)] bg-[#0f0f18] hover:-translate-y-0.5 hover:border-[var(--ax-violet)] motion-reduce:hover:translate-y-0',
                  isToday && isSelected && 'ring-[3px] ring-[rgba(196,181,253,0.55)]',
                )}
              >
                <b
                  className={cn(
                    'text-xs font-semibold sm:text-[0.85rem]',
                    isToday
                      ? 'text-white'
                      : list.length > 0
                        ? 'text-[#d3cdf0]'
                        : 'text-[var(--ax-muted)]',
                  )}
                >
                  {d}
                </b>

                {isToday && (
                  <span className="absolute top-2 right-2 hidden rounded-full bg-white px-1.5 py-0.5 text-[0.55rem] font-bold tracking-[0.1em] text-[var(--ax-magenta)] sm:inline-block">
                    TODAY
                  </span>
                )}

                {list.length > 0 && (
                  <>
                    <span className="hidden items-center sm:flex">
                      {list.slice(0, 3).map((c, ci) => (
                        <span
                          key={c.id}
                          style={{
                            background: AVATAR_GRADIENTS[(c.id + ci) % AVATAR_GRADIENTS.length],
                          }}
                          className={cn(
                            'grid h-[26px] w-[26px] shrink-0 place-items-center overflow-hidden rounded-full border-2 text-[0.58rem] font-bold text-white',
                            ci > 0 && '-ml-2',
                            isToday ? 'border-[#a21caf]' : 'border-[#0f0f18]',
                          )}
                        >
                          {c.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={c.image} alt="" className="h-full w-full object-cover" />
                          ) : (
                            getInitials(c.name)[0]
                          )}
                        </span>
                      ))}
                      {list.length > 3 && (
                        <span
                          className={cn(
                            'ml-1.5 text-[0.68rem] font-semibold',
                            isToday ? 'text-white' : 'text-[var(--ax-accent)]',
                          )}
                        >
                          +{list.length - 3}
                        </span>
                      )}
                    </span>

                    <span className="inline-block self-start rounded-full bg-[rgba(124,58,237,0.3)] px-1.5 py-[1px] text-center text-[0.66rem] font-semibold text-[var(--ax-accent)] sm:hidden">
                      {list.length}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Right Sticky Detail Panel */}
      <aside
        className="rounded-[22px] border border-[var(--ax-line)] p-[22px] lg:sticky lg:top-4"
        style={{
          background:
            'radial-gradient(500px 200px at 10% -10%, rgba(124,58,237,.14), transparent), var(--ax-card)',
        }}
      >
        <span className="inline-block rounded-full border border-[rgba(124,58,237,0.4)] bg-[rgba(124,58,237,0.18)] px-3 py-1 text-[0.66rem] font-semibold tracking-[0.12em] text-[var(--ax-accent)]">
          {DAYS_SHORT[selectedDateObj.getDay()]} {selectedDay.day}{' '}
          {MONTHS[selectedDay.month].slice(0, 3)}
          {isSelectedToday ? ' · TODAY' : ''}
        </span>

        <div className="mt-3 mb-1 font-ax-display text-[2.2rem] leading-none tracking-[0.04em] text-[var(--ax-text)] sm:text-[2.6rem]">
          {selectedList.length} birthday{selectedList.length === 1 ? '' : 's'}
        </div>

        {selectedList.length > 0 ? (
          <div className="relative mt-2">
            <div
              ref={listRef}
              tabIndex={0}
              role="region"
              aria-label={`Birthdays for ${DAYS_SHORT[selectedDateObj.getDay()]} ${selectedDay.day} ${MONTHS[selectedDay.month].slice(0, 3)}`}
              onScroll={updateScrollHint}
              className="max-h-[420px] overflow-y-auto overscroll-contain pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] [scrollbar-width:thin] [scrollbar-color:#7c3aed_#12101a]"
            >
              {selectedList.map((c, idx) => (
                <div
                  key={c.id}
                  className="flex items-center gap-3.5 rounded-xl border-t border-[var(--ax-line)] px-2 py-3 transition-colors hover:bg-[rgba(124,58,237,0.14)]"
                >
                  <span
                    style={{
                      background: AVATAR_GRADIENTS[(c.id + idx) % AVATAR_GRADIENTS.length],
                    }}
                    className="grid h-[46px] w-[46px] shrink-0 place-items-center overflow-hidden rounded-full text-[0.85rem] font-bold text-white shadow-[0_4px_14px_rgba(0,0,0,0.4)]"
                  >
                    {c.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.image} alt="" className="h-full w-full object-cover" />
                    ) : (
                      getInitials(c.name)
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <b className="block truncate text-[0.95rem] font-semibold text-[var(--ax-text)]">
                      {c.name}
                    </b>
                    {c.mediaId && c.mediaTitle ? (
                      <Link
                        href={`/anime/${c.mediaId}`}
                        className="block truncate text-[0.76rem] text-[var(--ax-muted)] hover:text-[var(--ax-accent)]"
                      >
                        {c.mediaTitle}
                      </Link>
                    ) : (
                      <small className="block truncate text-[0.76rem] text-[var(--ax-muted)]">
                        Anime character
                      </small>
                    )}
                  </div>

                  <span className="shrink-0 text-[0.76rem] font-semibold text-[var(--ax-accent)] tabular-nums">
                    <i className="not-italic text-[#e879f9]">♥</i> {formatFavs(c.favourites)}
                  </span>
                </div>
              ))}
            </div>

            {hasMoreBelow && (
              <div className="pointer-events-none relative -mt-6 flex items-end justify-center bg-gradient-to-t from-[#13131c] via-[#13131c]/85 to-transparent pt-6 pb-1">
                <span className="rounded-full border border-[var(--ax-line)] bg-[#191927]/95 px-2.5 py-0.5 text-[11px] font-medium text-[var(--ax-accent)]">
                  Scroll for more ({selectedList.length} total)
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="pt-8 pb-3 text-center text-[0.9rem] text-[var(--ax-muted)]">
            <div className="font-ax-kanji text-[4.4rem] leading-none text-[var(--ax-violet)] opacity-30">
              誕
            </div>
            <p className="mt-2">No birthdays on this day ✦</p>
          </div>
        )}

        <p className="mt-3 border-t border-[var(--ax-line)] px-1 pt-3 text-[0.8rem] text-[var(--ax-muted)]">
          With Following only on, you see characters from anime in your library.
        </p>
      </aside>
    </div>
  );
}
