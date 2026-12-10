'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { AiringScheduleEntry } from '@/lib/anilist/types';
import { useLibrary } from '@/components/providers/LibraryProvider';

const SCHEDULE_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedSchedule: { fetchedAt: number; entries: AiringScheduleEntry[] } | null = null;
let inflightPromise: Promise<AiringScheduleEntry[]> | null = null;

async function loadUpcomingSchedule(): Promise<AiringScheduleEntry[]> {
  const now = Date.now();
  if (cachedSchedule && now - cachedSchedule.fetchedAt < SCHEDULE_CACHE_TTL_MS) {
    return cachedSchedule.entries;
  }
  if (inflightPromise) return inflightPromise;

  const nowSec = Math.floor(now / 1000);
  const start = Math.floor(nowSec / 3600) * 3600;
  const end = start + 86400;

  inflightPromise = fetch(`/api/schedule?start=${start}&end=${end}`)
    .then(async (res) => {
      if (!res.ok) return [];
      const data = (await res.json()) as { entries?: AiringScheduleEntry[] };
      const entries = Array.isArray(data.entries) ? data.entries : [];
      cachedSchedule = { fetchedAt: Date.now(), entries };
      return entries;
    })
    .catch(() => [])
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

function formatCountdown(diffSec: number): string {
  if (diffSec <= 60) return '< 1m';
  const totalMins = Math.floor(diffSec / 60);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  return `${mins}m`;
}

export function TopBarUpNext() {
  const { entries: libraryEntries } = useLibrary();
  const [scheduleEntries, setScheduleEntries] = useState<AiringScheduleEntry[]>([]);
  const [nowSec, setNowSec] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    void loadUpcomingSchedule().then((list) => {
      if (!active) return;
      setNowSec(Math.floor(Date.now() / 1000));
      setScheduleEntries(list);
    });

    const timer = window.setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000));
    }, 30_000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const upNext = useMemo(() => {
    if (nowSec === null || scheduleEntries.length === 0) return null;
    const future = scheduleEntries
      .filter((e) => e.airingAt > nowSec && e.media?.id)
      .sort((a, b) => a.airingAt - b.airingAt);

    if (future.length === 0) return null;

    const tracked = future.find((e) => libraryEntries.has(e.media.id));
    return tracked ?? future[0];
  }, [libraryEntries, nowSec, scheduleEntries]);

  if (!upNext || nowSec === null) return null;

  const title = upNext.media.title;
  const countdown = formatCountdown(upNext.airingAt - nowSec);
  const label = `${title} · Ep ${upNext.episode}`;

  return (
    <Link
      href={`/anime/${upNext.media.id}`}
      title={`Up next in ${countdown}: ${label}`}
      aria-label={`Up next in ${countdown}: ${label}`}
      className="relative z-10 hidden h-[44px] max-w-[260px] shrink-0 items-center gap-2.5 rounded-[16px] border border-[#3b2f6b] bg-[linear-gradient(90deg,rgba(124,58,237,0.16),rgba(192,38,211,0.10)_55%,rgba(23,16,43,0.92))] pr-3.5 pl-1.5 shadow-[0_0_20px_rgba(124,58,237,0.16)] transition-colors hover:border-[#a78bfa]/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] lg:flex motion-reduce:transition-none"
    >
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] bg-[linear-gradient(135deg,#7c3aed,#d946ef)] shadow-[0_0_16px_rgba(217,70,239,0.5)] motion-reduce:shadow-none"
      >
        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/25">
          <span className="h-2 w-2 rounded-full bg-white" />
        </span>
      </span>

      <span className="flex min-w-0 flex-col">
        <span className="truncate font-heading text-[10px] leading-tight font-semibold tracking-[0.08em] text-[#c4b5fd] uppercase">
          UP NEXT · {countdown}
        </span>
        <span className="truncate text-xs leading-tight font-semibold text-white">
          {label}
        </span>
      </span>
    </Link>
  );
}

interface ClockSnapshot {
  dateLabel: string;
  istTime: string;
  jstTime: string;
}

function readClockSnapshot(date: Date): ClockSnapshot {
  const weekday = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'Asia/Kolkata',
  })
    .format(date)
    .toUpperCase();
  const day = new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(date);
  const month = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    timeZone: 'Asia/Kolkata',
  })
    .format(date)
    .toUpperCase();

  const istTime = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(date);

  const jstTime = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Tokyo',
  }).format(date);

  return {
    dateLabel: `${weekday} ${day} ${month}`,
    istTime,
    jstTime,
  };
}

export function TopBarClock() {
  const [clock, setClock] = useState<ClockSnapshot | null>(null);

  useEffect(() => {
    const update = () => setClock(readClockSnapshot(new Date()));
    const initTimer = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 15_000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(timer);
    };
  }, []);

  if (!clock) return null;

  return (
    <div className="relative z-10 hidden shrink-0 items-center gap-4 xl:flex">
      <div aria-hidden="true" className="h-7 w-px bg-[#26223a]" />
      <div className="flex flex-col justify-center">
        <span className="font-heading text-[10px] leading-tight font-semibold tracking-[0.12em] text-[#9d97bd] uppercase">
          {clock.dateLabel}
        </span>
        <span className="font-heading text-[13px] leading-tight font-bold tracking-[0.02em] text-[#d8c9ff] tabular-nums">
          {clock.istTime} IST · {clock.jstTime} JST
        </span>
      </div>
    </div>
  );
}
