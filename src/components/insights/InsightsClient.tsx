'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { InsightsDashboardData } from '@/lib/actions/profile';
import { toStudioSlug } from '@/lib/anilist/studioSlug';
import { PageHero } from '@/components/ui/PageHero';
import { cn } from '@/lib/utils';

interface InsightsClientProps {
  data: InsightsDashboardData;
}

const GENRE_COLORS = [
  '#D946EF',
  '#A855F7',
  '#38BDF8',
  '#818CF8',
  '#F59E0B',
  '#34D399',
];

const FORMAT_COLORS = [
  '#A855F7',
  '#38BDF8',
  '#34D399',
  '#F59E0B',
  '#F472B6',
  '#C084FC',
];

const EPISODE_COL_COLORS: Record<string, string> = {
  '1': 'from-[#38BDF8] to-[#818CF8]',
  '2–13': 'from-[#10B981] to-[#34D399]',
  '14–26': 'from-[#A855F7] to-[#D946EF]',
  '27+': 'from-[#F59E0B] to-[#F472B6]',
};

const STUDIO_COLORS = ['#D946EF', '#A855F7', '#38BDF8'];

const CARD_CLASS =
  'min-w-0 rounded-2xl border border-[#241E3A] bg-[#12101F] shadow-[0_14px_36px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.04)] transition-colors hover:border-purple-400/40';

function formatWatchHoursMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hours}h ${mins}m`;
}

function buildSmoothAreaPaths(
  points: Array<{ x: number; y: number }>,
  baseY: number,
  minY: number,
): { linePath: string; areaPath: string } {
  if (points.length === 0) return { linePath: '', areaPath: '' };
  if (points.length === 1) {
    const p = points[0];
    return {
      linePath: `M ${p.x} ${p.y}`,
      areaPath: '',
    };
  }

  let line = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = Math.min(baseY, Math.max(minY, p1.y + (p2.y - p0.y) / 6));
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = Math.min(baseY, Math.max(minY, p2.y - (p3.y - p1.y) / 6));

    line += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }

  const last = points[points.length - 1];
  const first = points[0];
  const area = `${line} L ${last.x.toFixed(2)} ${baseY.toFixed(2)} L ${first.x.toFixed(2)} ${baseY.toFixed(2)} Z`;
  return { linePath: line, areaPath: area };
}

export function InsightsClient({ data }: InsightsClientProps) {
  const {
    totalEntries,
    completedCount,
    completionPercent,
    episodesWatched,
    watchTimeMinutes,
    moviesWatched,
    statusCounts,
    comingUp,
    topGenres,
    topFormats,
    topStudios,
    releaseYears,
    earlierReleaseYearCount,
    episodeLengths,
    unknownEpisodeLengthCount,
    longestCompleted,
    missingFromSeries,
    waitingForDubCount,
  } = data;

  const [hoveredFormat, setHoveredFormat] = useState<string | null>(null);
  const [lockedFormat, setLockedFormat] = useState<string | null>(null);
  const [activeGenre, setActiveGenre] = useState<string | null>(null);
  const [activeEpBucket, setActiveEpBucket] = useState<string | null>(null);
  const [activeYear, setActiveYear] = useState<number | null>(null);

  const statusItems = [
    { key: 'watching', label: 'Watching', count: statusCounts.watching, color: '#38BDF8' },
    { key: 'plan_to_watch', label: 'Plan to watch', count: statusCounts.plan_to_watch, color: '#FBBF24' },
    { key: 'completed', label: 'Completed', count: statusCounts.completed, color: '#34D399' },
  ];
  const statusSum = statusItems.reduce((sum, s) => sum + s.count, 0);
  const approxWatchDays = Math.round(Math.max(0, watchTimeMinutes) / (60 * 24));
  const remainingCount = Math.max(0, totalEntries - completedCount);

  const visibleMissing = missingFromSeries.slice(0, 5);
  const visibleStudios = topStudios.slice(0, 3);
  const top3StudioTotal = visibleStudios.reduce((sum, s) => sum + s.count, 0);

  // Semicircle gauge (r = 48, arc length = pi * 48)
  const gaugeArcLen = Math.PI * 48;
  const gaugeDash = totalEntries > 0 ? (Math.min(100, Math.max(0, completionPercent)) / 100) * gaugeArcLen : 0;

  // Formats donut
  const formatTotal = topFormats.reduce((sum, f) => sum + f.count, 0);
  const donutRadius = 46;
  const donutCirc = 2 * Math.PI * donutRadius;
  const activeFormatName = hoveredFormat ?? lockedFormat;
  const activeFormatObj = activeFormatName
    ? topFormats.find((f) => f.name === activeFormatName) ?? null
    : null;

  // Episode length columns
  const maxLengthCount = Math.max(1, ...episodeLengths.map((l) => l.count));
  const peakLengthCount = Math.max(0, ...episodeLengths.map((l) => l.count));
  const activeEpObj = activeEpBucket
    ? episodeLengths.find((l) => l.label === activeEpBucket) ?? null
    : null;

  // Genre radar
  const radarGenres = topGenres.slice(0, 6);
  const radarCx = 120;
  const radarCy = 120;
  const radarMaxR = 80;
  const radarLevels = [0.25, 0.5, 0.75, 1];
  const radarAngleAt = (i: number) => (-Math.PI / 2) + (i * 2 * Math.PI) / radarGenres.length;
  const radarPoint = (r: number, i: number) => ({
    x: radarCx + r * Math.cos(radarAngleAt(i)),
    y: radarCy + r * Math.sin(radarAngleAt(i)),
  });
  const activeGenreObj = activeGenre
    ? radarGenres.find((g) => g.name === activeGenre) ?? null
    : null;

  // Release year area chart
  const areaPadL = 26;
  const areaPadR = 16;
  const areaPadT = 20;
  const areaPadB = 28;
  const areaW = 320 - areaPadL - areaPadR;
  const areaH = 155 - areaPadT - areaPadB;
  const areaMaxVal = Math.max(1, ...releaseYears.map((y) => y.count));
  const areaMidVal = areaMaxVal >= 2 ? Math.round(areaMaxVal / 2) : null;
  const areaTicks = areaMidVal && areaMidVal < areaMaxVal ? [0, areaMidVal, areaMaxVal] : [0, areaMaxVal];
  const areaPoints = releaseYears.map((y, i) => ({
    ...y,
    x:
      releaseYears.length === 1
        ? areaPadL + areaW / 2
        : areaPadL + (i * areaW) / (releaseYears.length - 1),
    y: areaPadT + areaH - (y.count / areaMaxVal) * areaH,
  }));
  const { linePath: areaLinePath, areaPath: areaFillPath } = buildSmoothAreaPaths(
    areaPoints,
    areaPadT + areaH,
    areaPadT,
  );
  const peakYear = releaseYears.reduce<{ year: number; count: number } | null>(
    (best, cur) => (!best || cur.count > best.count || (cur.count === best.count && cur.year > best.year) ? cur : best),
    null,
  );
  const activeYearObj = activeYear !== null
    ? releaseYears.find((y) => y.year === activeYear) ?? null
    : null;

  return (
    <div className="theme-anime w-full min-w-0 space-y-4 sm:space-y-5">
      <PageHero
        title="Insights"
        subtitle="Your anime library breakdown, watch stats, and what's next."
        kanji="記"
      />

      {/* Row 1: 4 Core KPI Cards */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className={cn(CARD_CLASS, 'space-y-1 p-4 sm:p-5')}>
          <div className="truncate text-xs font-medium text-slate-400">Total tracked</div>
          <div className="text-[26px] leading-tight font-extrabold text-white tabular-nums sm:text-3xl">
            {totalEntries}
          </div>
          <div className="text-[11px] text-slate-400">Watching + Plan to Watch + Completed</div>
        </div>

        <div className={cn(CARD_CLASS, 'space-y-1 p-4 sm:p-5')}>
          <div className="truncate text-xs font-medium text-slate-400">Episodes watched</div>
          <div className="text-[26px] leading-tight font-extrabold text-sky-400 tabular-nums sm:text-3xl">
            {episodesWatched.toLocaleString('en-US')}
          </div>
          <div className="text-[11px] text-slate-400">from completed anime</div>
        </div>

        <div className={cn(CARD_CLASS, 'space-y-1 p-4 sm:p-5')}>
          <div className="truncate text-xs font-medium text-slate-400">Watch time</div>
          <div className="bg-gradient-to-r from-[#C084FC] to-[#D946EF] bg-clip-text text-[24px] leading-tight font-extrabold text-transparent tabular-nums sm:text-3xl">
            {formatWatchHoursMinutes(watchTimeMinutes)}
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            ≈ {approxWatchDays.toLocaleString('en-US')}{' '}
            {approxWatchDays === 1 ? 'day' : 'days'} · from completed episodes
          </div>
        </div>

        <div className={cn(CARD_CLASS, 'space-y-1 p-4 sm:p-5')}>
          <div className="truncate text-xs font-medium text-slate-400">Movies watched</div>
          <div className="text-[26px] leading-tight font-extrabold text-emerald-400 tabular-nums sm:text-3xl">
            {moviesWatched}
          </div>
          <div className="text-[11px] text-slate-400">completed movies only</div>
        </div>
      </section>

      {/* Row 2: Longest anime completed + Completion rate (Semicircle Gauge) */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className={cn(CARD_CLASS, 'flex items-center justify-between gap-4 p-4 sm:p-5')}>
          {!longestCompleted ? (
            <div className="space-y-1">
              <span className="text-xs font-medium text-slate-400">Longest anime completed</span>
              <p className="text-sm text-slate-300">
                Complete an anime with episode counts to see your longest watch.
              </p>
            </div>
          ) : (
            <>
              <Link
                href={`/anime/${longestCompleted.anilistId}`}
                className="min-w-0 flex-1 space-y-1 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
              >
                <span className="block text-xs font-medium text-slate-400">
                  Longest anime completed
                </span>
                <h2 className="truncate text-lg font-extrabold text-white transition-colors hover:text-[#c4b5fd] sm:text-2xl">
                  {longestCompleted.title}
                </h2>
                <p className="font-mono text-xs text-slate-400 tabular-nums">
                  {longestCompleted.episodes} episodes
                  {longestCompleted.totalMinutes > 0
                    ? ` · ${formatWatchHoursMinutes(longestCompleted.totalMinutes)}`
                    : ''}
                </p>
              </Link>
              <span className="shrink-0 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs font-extrabold text-emerald-300 tabular-nums">
                {longestCompleted.episodes} eps
              </span>
            </>
          )}
        </div>

        <div className={cn(CARD_CLASS, 'flex items-center justify-between gap-4 p-4 sm:p-5')}>
          {totalEntries === 0 ? (
            <div className="space-y-1">
              <span className="text-xs font-medium text-slate-400">Completion rate</span>
              <p className="text-sm text-slate-300">
                Add anime to your library to track your completion rate.
              </p>
            </div>
          ) : (
            <>
              <div className="min-w-0 space-y-1">
                <span className="text-xs font-medium text-slate-400">Completion rate</span>
                <div className="text-xl leading-tight font-extrabold text-white tabular-nums sm:text-2xl">
                  {completedCount} of {totalEntries} completed
                </div>
                <p className="font-mono text-xs text-slate-400 tabular-nums">
                  {remainingCount} left · {statusCounts.watching} watching · {statusCounts.plan_to_watch} planned
                </p>
              </div>
              <div className="relative flex h-[74px] w-28 shrink-0 items-end justify-center sm:w-32">
                <svg
                  viewBox="0 0 120 70"
                  className="h-full w-full overflow-visible"
                  role="img"
                  aria-label={`Completion rate: ${completionPercent}% (${completedCount} of ${totalEntries} completed)`}
                >
                  <defs>
                    <linearGradient id="insightsGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#A855F7" />
                      <stop offset="100%" stopColor="#34D399" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 12 62 A 48 48 0 0 1 108 62"
                    fill="none"
                    stroke="#241E3A"
                    strokeWidth="11"
                    strokeLinecap="round"
                  />
                  {gaugeDash > 0 && (
                    <path
                      d="M 12 62 A 48 48 0 0 1 108 62"
                      fill="none"
                      stroke="url(#insightsGaugeGrad)"
                      strokeWidth="11"
                      strokeLinecap="round"
                      strokeDasharray={`${gaugeDash.toFixed(2)} ${gaugeArcLen.toFixed(2)}`}
                    />
                  )}
                </svg>
                <span className="absolute bottom-0 font-mono text-xs font-extrabold text-emerald-400 tabular-nums">
                  {completionPercent}%
                </span>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Row 3: Library status (counts only) + Coming up for you */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className={cn(CARD_CLASS, 'flex flex-col justify-between gap-4 p-4 sm:p-6 lg:col-span-5')}>
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-white">Library status</h2>
              <Link
                href="/library"
                className="shrink-0 font-mono text-[11px] font-semibold text-[#C084FC] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
              >
                Open Library
              </Link>
            </div>

            {totalEntries === 0 || statusSum === 0 ? (
              <div className="space-y-3 pt-1">
                <p className="text-sm text-slate-400">
                  No anime in your library yet. Start tracking shows to see your status breakdown.
                </p>
                <Link
                  href="/explore"
                  className="inline-flex items-center rounded-xl bg-[linear-gradient(135deg,#a855f7,#7c3aed)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
                >
                  Open Explore
                </Link>
              </div>
            ) : (
              <>
                <div
                  className="flex h-3.5 w-full gap-0.5 overflow-hidden rounded-full border border-[#241E3A] bg-[#090811] p-0.5"
                  role="img"
                  aria-label={`Library status: ${statusItems
                    .map((s) => `${s.label} ${s.count}`)
                    .join(', ')}`}
                >
                  {statusItems
                    .filter((s) => s.count > 0)
                    .map((s) => (
                      <div
                        key={s.key}
                        style={{
                          width: `${(s.count / statusSum) * 100}%`,
                          backgroundColor: s.color,
                        }}
                        className="h-full first:rounded-l-full last:rounded-r-full"
                      />
                    ))}
                </div>

                <ul className="space-y-2.5 text-sm">
                  {statusItems.map((s) => (
                    <li
                      key={s.key}
                      className="flex items-center justify-between border-b border-white/[0.05] py-1 last:border-b-0"
                    >
                      <span className="inline-flex items-center gap-2 text-slate-200">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: s.color }}
                        />
                        <span>{s.label}</span>
                      </span>
                      <span
                        className={cn(
                          'font-mono font-bold tabular-nums',
                          s.key === 'completed' ? 'text-emerald-400' : 'text-white',
                        )}
                      >
                        {s.count}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            <div className="flex items-center justify-between border-t border-white/[0.08] pt-3 text-sm">
              <span className="inline-flex items-center gap-2 text-slate-200">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#C084FC]"
                />
                <span>Waiting for dub</span>
              </span>
              <span className="font-mono font-bold text-[#C084FC] tabular-nums">
                {waitingForDubCount}
              </span>
            </div>
          </div>
        </section>

        <section className={cn(CARD_CLASS, 'space-y-3 p-4 sm:p-6 lg:col-span-7')}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white">Coming up for you</h2>
            <Link
              href="/calendar"
              className="shrink-0 font-mono text-[11px] font-semibold text-[#C084FC] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
            >
              Calendar
            </Link>
          </div>

          {comingUp.length === 0 ? (
            <p className="pt-2 text-sm text-slate-400">
              No upcoming episodes, followed premieres, or dub watches right now.
            </p>
          ) : (
            <ul className="ax-schedule-scroll h-[188px] divide-y divide-white/[0.06] overflow-y-auto pr-1">
              {comingUp.map((item) => (
                <li key={`${item.kind}-${item.anilistId}`}>
                  <Link
                    href={`/anime/${item.anilistId}`}
                    className="flex items-center justify-between gap-3 py-3 text-sm transition-colors hover:text-[#c4b5fd]"
                  >
                    <span className="min-w-0 flex-1 truncate font-semibold text-white">
                      {item.title}
                    </span>
                    <span className="max-w-[48%] shrink-0 truncate rounded-full border border-purple-400/35 bg-purple-500/15 px-3 py-1 font-mono text-[11px] font-semibold text-purple-200 tabular-nums">
                      {item.label}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </section>

      {/* Row 4: Top genres (Radar or Bars if <3) + Formats (Interactive Donut) */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className={cn(CARD_CLASS, 'space-y-4 p-4 sm:p-6 lg:col-span-7')}>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white">Top genres</h2>
              <p className="text-[11px] text-slate-400">
                {activeGenreObj
                  ? `${activeGenreObj.name}: ${activeGenreObj.count} ${activeGenreObj.count === 1 ? 'title' : 'titles'} (${activeGenreObj.percent}%)`
                  : radarGenres.length >= 3
                    ? `Radar profile across your ${radarGenres.length} most-watched genres`
                    : 'Share of your tracked library'}
              </p>
            </div>
            <span className="shrink-0 rounded-md border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#C084FC]">
              {radarGenres.length >= 3 ? 'RADAR' : 'GENRES'}
            </span>
          </div>

          {radarGenres.length === 0 ? (
            <p className="pt-2 text-sm text-slate-400">
              No genre data yet. Add anime to your library to see your top genres.
            </p>
          ) : radarGenres.length < 3 ? (
            <div className="space-y-3.5 pt-1">
              {radarGenres.map((genre, idx) => {
                const widthPct =
                  totalEntries > 0 ? Math.max(4, (genre.count / totalEntries) * 100) : 0;
                const color = GENRE_COLORS[idx % GENRE_COLORS.length];
                return (
                  <div key={genre.name} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 truncate font-medium text-slate-200">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <span className="truncate">{genre.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-white tabular-nums">
                        {genre.count} {genre.count === 1 ? 'title' : 'titles'} ·{' '}
                        <span className="text-slate-400">{genre.percent}%</span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#221f36]">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${widthPct}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-6">
              <div className="flex h-52 w-52 shrink-0 items-center justify-center sm:h-56 sm:w-56">
                <svg
                  viewBox="0 0 240 240"
                  className="h-full w-full overflow-visible"
                  role="img"
                  aria-label={`Top genres radar: ${radarGenres
                    .map((g) => `${g.name} ${g.count} titles (${g.percent}%)`)
                    .join(', ')}`}
                >
                  <defs>
                    <radialGradient id="insightsRadarFill" cx="50%" cy="50%" r="60%">
                      <stop offset="0%" stopColor="#D946EF" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#A855F7" stopOpacity="0.12" />
                    </radialGradient>
                  </defs>

                  {radarLevels.map((lvl) => {
                    const pts = radarGenres
                      .map((_, i) => {
                        const p = radarPoint(radarMaxR * lvl, i);
                        return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
                      })
                      .join(' ');
                    return (
                      <polygon
                        key={lvl}
                        points={pts}
                        fill="none"
                        stroke="#2D254A"
                        strokeWidth="1"
                      />
                    );
                  })}

                  {radarGenres.map((g, i) => {
                    const edge = radarPoint(radarMaxR, i);
                    const lbl = radarPoint(radarMaxR + 18, i);
                    return (
                      <g key={g.name}>
                        <line
                          x1={radarCx}
                          y1={radarCy}
                          x2={edge.x}
                          y2={edge.y}
                          stroke="#2D254A"
                          strokeWidth="1"
                        />
                        <text
                          x={lbl.x}
                          y={lbl.y + 3}
                          textAnchor="middle"
                          fill="#94A3B8"
                          fontSize="9.5"
                          fontWeight="600"
                          className="font-mono"
                        >
                          {g.name.length > 7 ? `${g.name.slice(0, 6)}…` : g.name}
                        </text>
                      </g>
                    );
                  })}

                  <polygon
                    points={radarGenres
                      .map((g, i) => {
                        const pct = Math.min(100, Math.max(0, g.percent));
                        const p = radarPoint((pct / 100) * radarMaxR, i);
                        return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
                      })
                      .join(' ')}
                    fill="url(#insightsRadarFill)"
                    stroke="#D946EF"
                    strokeWidth="2"
                  />

                  {radarGenres.map((g, i) => {
                    const pct = Math.min(100, Math.max(0, g.percent));
                    const p = radarPoint((pct / 100) * radarMaxR, i);
                    const color = GENRE_COLORS[i % GENRE_COLORS.length];
                    const isActive = activeGenre === g.name;
                    return (
                      <circle
                        key={g.name}
                        cx={p.x}
                        cy={p.y}
                        r={isActive ? 6 : 4}
                        fill="#090811"
                        stroke={color}
                        strokeWidth={isActive ? 3 : 2.2}
                        tabIndex={0}
                        role="button"
                        aria-label={`${g.name}: ${g.count} ${g.count === 1 ? 'title' : 'titles'} (${g.percent}%)`}
                        className="cursor-pointer transition-all focus:outline-none"
                        onMouseEnter={() => setActiveGenre(g.name)}
                        onMouseLeave={() => setActiveGenre((prev) => (prev === g.name ? null : prev))}
                        onFocus={() => setActiveGenre(g.name)}
                        onBlur={() => setActiveGenre((prev) => (prev === g.name ? null : prev))}
                        onClick={() => setActiveGenre((prev) => (prev === g.name ? null : g.name))}
                      />
                    );
                  })}
                </svg>
              </div>

              <ul className="grid w-full min-w-0 flex-1 grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:grid-cols-1">
                {radarGenres.map((g, idx) => {
                  const color = GENRE_COLORS[idx % GENRE_COLORS.length];
                  const isActive = activeGenre === g.name;
                  return (
                    <li key={g.name}>
                      <button
                        type="button"
                        onMouseEnter={() => setActiveGenre(g.name)}
                        onMouseLeave={() => setActiveGenre((prev) => (prev === g.name ? null : prev))}
                        onFocus={() => setActiveGenre(g.name)}
                        onBlur={() => setActiveGenre((prev) => (prev === g.name ? null : prev))}
                        onClick={() => setActiveGenre((prev) => (prev === g.name ? null : g.name))}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left text-xs transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
                          isActive
                            ? 'border-purple-400/60 bg-[#19162B]'
                            : 'border-[#241E3A] bg-[#090811]/70 hover:border-purple-400/40',
                        )}
                      >
                        <span className="inline-flex min-w-0 items-center gap-2 font-medium text-slate-200">
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          <span className="truncate">{g.name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] font-bold text-white tabular-nums">
                          {g.count} · <span className="text-slate-400">{g.percent}%</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>

        <section className={cn(CARD_CLASS, 'flex flex-col justify-between gap-4 p-4 sm:p-6 lg:col-span-5')}>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white">Formats</h2>
              <p className="text-[11px] text-slate-400">Hover or tap segments to inspect count</p>
            </div>
            <span className="shrink-0 rounded-md border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
              DONUT
            </span>
          </div>

          {formatTotal === 0 ? (
            <p className="pt-2 text-sm text-slate-400">No anime formats recorded yet.</p>
          ) : (
            <div className="flex flex-col items-center justify-between gap-5 sm:flex-row sm:gap-6">
              <div className="relative flex h-36 w-36 shrink-0 items-center justify-center sm:h-40 sm:w-40">
                <svg
                  viewBox="0 0 120 120"
                  className="h-full w-full -rotate-90"
                  role="img"
                  aria-label={`Formats breakdown: ${topFormats
                    .map((f) => `${f.name} ${f.count}`)
                    .join(', ')}`}
                >
                  <circle
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    stroke="#221f36"
                    strokeWidth="14"
                  />
                  {(() => {
                    let offset = 0;
                    return topFormats.map((fmt, idx) => {
                      const ratio = fmt.count / formatTotal;
                      const len = ratio * donutCirc;
                      const dashOffset = -offset;
                      offset += len;
                      const color = FORMAT_COLORS[idx % FORMAT_COLORS.length];
                      const isActive = activeFormatObj?.name === fmt.name;
                      return (
                        <circle
                          key={fmt.name}
                          cx="60"
                          cy="60"
                          r={donutRadius}
                          fill="none"
                          stroke={color}
                          strokeWidth={isActive ? 16 : 14}
                          strokeDasharray={`${len} ${Math.max(0, donutCirc - len)}`}
                          strokeDashoffset={dashOffset}
                          tabIndex={0}
                          role="button"
                          aria-label={`${fmt.name}: ${fmt.count}`}
                          className="cursor-pointer transition-all focus:outline-none"
                          onMouseEnter={() => setHoveredFormat(fmt.name)}
                          onMouseLeave={() => setHoveredFormat(null)}
                          onFocus={() => setHoveredFormat(fmt.name)}
                          onBlur={() => setHoveredFormat(null)}
                          onClick={() =>
                            setLockedFormat((prev) => (prev === fmt.name ? null : fmt.name))
                          }
                        />
                      );
                    });
                  })()}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                  <span className="text-2xl font-extrabold text-white tabular-nums">
                    {activeFormatObj ? activeFormatObj.count : formatTotal}
                  </span>
                  <span className="max-w-full truncate font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                    {activeFormatObj ? activeFormatObj.name : 'Total'}
                  </span>
                </div>
              </div>

              <ul className="w-full min-w-0 flex-1 space-y-1.5">
                {topFormats.map((fmt, idx) => {
                  const color = FORMAT_COLORS[idx % FORMAT_COLORS.length];
                  const isActive = activeFormatObj?.name === fmt.name;
                  return (
                    <li key={fmt.name}>
                      <button
                        type="button"
                        onMouseEnter={() => setHoveredFormat(fmt.name)}
                        onMouseLeave={() => setHoveredFormat(null)}
                        onFocus={() => setHoveredFormat(fmt.name)}
                        onBlur={() => setHoveredFormat(null)}
                        onClick={() =>
                          setLockedFormat((prev) => (prev === fmt.name ? null : fmt.name))
                        }
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
                          isActive ? 'bg-[#19162B]' : 'hover:bg-[#19162B]',
                        )}
                      >
                        <span className="inline-flex min-w-0 items-center gap-2 font-medium text-slate-200">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          <span className="truncate">{fmt.name}</span>
                        </span>
                        <span className="shrink-0 font-mono font-bold text-white tabular-nums">
                          {fmt.count}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      </section>

      {/* Row 5: Episode length (Vertical Columns) + Release year (Area Line) + Missing from your series */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className={cn(CARD_CLASS, 'flex flex-col justify-between gap-4 p-4 sm:p-6')}>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white">Episode length</h2>
              <p className="text-[11px] text-slate-400">
                {activeEpObj
                  ? `${activeEpObj.label === '1' ? '1 ep' : activeEpObj.label}: ${activeEpObj.count} ${activeEpObj.count === 1 ? 'title' : 'titles'}`
                  : 'Series only distribution'}
              </p>
            </div>
            <span className="shrink-0 rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
              COLUMNS
            </span>
          </div>

          {episodeLengths.length === 0 && unknownEpisodeLengthCount === 0 ? (
            <p className="pt-2 text-sm text-slate-400">No non-movie anime in your library yet.</p>
          ) : (
            <div className="space-y-3">
              {episodeLengths.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No known episode counts for your non-movie anime yet.
                </p>
              ) : (
                <div className="flex h-48 items-end justify-between gap-2.5 pt-4 sm:gap-3">
                  {episodeLengths.map((len) => {
                    const heightPct =
                      len.count > 0 ? Math.max(10, Math.round((len.count / maxLengthCount) * 100)) : 0;
                    const isPeak = len.count > 0 && len.count === peakLengthCount;
                    const gradClass =
                      EPISODE_COL_COLORS[len.label] ?? 'from-[#A855F7] to-[#D946EF]';
                    const displayLabel = len.label === '1' ? '1 ep' : len.label;
                    return (
                      <button
                        key={len.label}
                        type="button"
                        onMouseEnter={() => setActiveEpBucket(len.label)}
                        onMouseLeave={() =>
                          setActiveEpBucket((prev) => (prev === len.label ? null : prev))
                        }
                        onFocus={() => setActiveEpBucket(len.label)}
                        onBlur={() =>
                          setActiveEpBucket((prev) => (prev === len.label ? null : prev))
                        }
                        onClick={() =>
                          setActiveEpBucket((prev) => (prev === len.label ? null : len.label))
                        }
                        aria-label={`${displayLabel}: ${len.count} ${len.count === 1 ? 'title' : 'titles'}`}
                        className="group flex h-full flex-1 flex-col items-center justify-end gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
                      >
                        <span
                          className={cn(
                            'font-mono text-xs font-bold tabular-nums',
                            isPeak ? 'text-emerald-300' : 'text-slate-300',
                          )}
                        >
                          {len.count}
                        </span>
                        <div className="flex w-full max-w-[44px] flex-1 items-end rounded-t-xl border border-[#241E3A]/60 bg-[#090811] p-0.5">
                          <div
                            className={cn(
                              'w-full rounded-t-lg bg-gradient-to-t transition-all group-hover:brightness-125',
                              gradClass,
                            )}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="whitespace-nowrap font-mono text-[10.5px] text-slate-400">
                          {displayLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {unknownEpisodeLengthCount > 0 && (
                <p className="border-t border-white/[0.06] pt-2.5 font-mono text-[11px] text-slate-400 tabular-nums">
                  Unknown episode count: {unknownEpisodeLengthCount}{' '}
                  {unknownEpisodeLengthCount === 1 ? 'title' : 'titles'}
                </p>
              )}
            </div>
          )}
        </section>

        <section className={cn(CARD_CLASS, 'flex flex-col justify-between gap-4 p-4 sm:p-6')}>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white">Anime by release year</h2>
              <p className="truncate text-[11px] text-slate-400">
                {activeYearObj
                  ? `${activeYearObj.year}: ${activeYearObj.count} ${activeYearObj.count === 1 ? 'title' : 'titles'}`
                  : peakYear
                    ? `Peak year: ${peakYear.year} (${peakYear.count} ${peakYear.count === 1 ? 'title' : 'titles'})`
                    : 'Latest release years'}
              </p>
            </div>
            <span className="shrink-0 rounded-md border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
              TREND
            </span>
          </div>

          {releaseYears.length === 0 ? (
            <p className="pt-2 text-sm text-slate-400">No release year data recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              <div className="flex h-48 w-full flex-col justify-end">
                <svg
                  viewBox="0 0 320 155"
                  className="h-full w-full overflow-visible"
                  role="img"
                  aria-label={`Anime by release year: ${releaseYears
                    .map((y) => `${y.year} ${y.count}`)
                    .join(', ')}${earlierReleaseYearCount > 0 ? `, Earlier ${earlierReleaseYearCount}` : ''}`}
                >
                  <defs>
                    <linearGradient id="insightsAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.42" />
                      <stop offset="100%" stopColor="#A855F7" stopOpacity="0.02" />
                    </linearGradient>
                    <linearGradient id="insightsLineStroke" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#A855F7" />
                      <stop offset="50%" stopColor="#38BDF8" />
                      <stop offset="100%" stopColor="#34D399" />
                    </linearGradient>
                  </defs>

                  {areaTicks.map((val) => {
                    const y = areaPadT + areaH - (val / areaMaxVal) * areaH;
                    return (
                      <g key={val}>
                        <line
                          x1={areaPadL}
                          y1={y}
                          x2={320 - areaPadR}
                          y2={y}
                          stroke="#241E3A"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                        <text
                          x={areaPadL - 6}
                          y={y + 3}
                          textAnchor="end"
                          fill="#64748B"
                          fontSize="9"
                          className="font-mono"
                        >
                          {val}
                        </text>
                      </g>
                    );
                  })}

                  {areaFillPath && <path d={areaFillPath} fill="url(#insightsAreaFill)" />}
                  {areaPoints.length > 1 && (
                    <path
                      d={areaLinePath}
                      fill="none"
                      stroke="url(#insightsLineStroke)"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  )}

                  {areaPoints.map((p) => {
                    const isActive = activeYear === p.year;
                    return (
                      <g key={p.year}>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={isActive ? 6 : 4.2}
                          fill="#090811"
                          stroke="#38BDF8"
                          strokeWidth={isActive ? 3 : 2.2}
                          tabIndex={0}
                          role="button"
                          aria-label={`${p.year}: ${p.count} ${p.count === 1 ? 'title' : 'titles'}`}
                          className="cursor-pointer transition-all focus:outline-none"
                          onMouseEnter={() => setActiveYear(p.year)}
                          onMouseLeave={() =>
                            setActiveYear((prev) => (prev === p.year ? null : prev))
                          }
                          onFocus={() => setActiveYear(p.year)}
                          onBlur={() =>
                            setActiveYear((prev) => (prev === p.year ? null : prev))
                          }
                          onClick={() =>
                            setActiveYear((prev) => (prev === p.year ? null : p.year))
                          }
                        />
                        <text
                          x={p.x}
                          y={areaPadT + areaH + 18}
                          textAnchor="middle"
                          fill="#94A3B8"
                          fontSize="10"
                          className="font-mono"
                        >
                          {p.year}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {earlierReleaseYearCount > 0 && (
                <p className="border-t border-white/[0.06] pt-2.5 font-mono text-[11px] text-slate-400 tabular-nums">
                  Earlier: {earlierReleaseYearCount}{' '}
                  {earlierReleaseYearCount === 1 ? 'title' : 'titles'}
                </p>
              )}
            </div>
          )}
        </section>

        <section className={cn(CARD_CLASS, 'flex flex-col gap-3 p-4 sm:p-6')}>
          <h2 className="text-base font-bold text-white">Missing from your series</h2>
          {visibleMissing.length === 0 ? (
            <p className="pt-2 text-sm text-slate-400">
              No unwatched released seasons or movies found for your started series.
            </p>
          ) : (
            <ul className="flex-1 divide-y divide-white/[0.06]">
              {visibleMissing.map((item) => {
                const showSeriesSub =
                  Boolean(item.seriesTitle?.trim()) &&
                  item.seriesTitle.trim().toLowerCase() !== item.title.trim().toLowerCase();
                return (
                  <li key={item.anilistId}>
                    <Link
                      href={`/anime/${item.anilistId}`}
                      className="flex items-center justify-between gap-2 py-2.5 transition-colors hover:text-[#c4b5fd]"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white sm:text-sm">
                          {item.title}
                        </p>
                        {showSeriesSub && (
                          <p className="truncate text-[11px] text-slate-400">{item.seriesTitle}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full border border-[#241E3A] bg-[#090811] px-2 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
                        {item.format || 'TV'}
                        {item.year ? ` · ${item.year}` : ''}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </section>

      {/* Row 6: Most watched studios (Top 3 Ring Cards) */}
      <section className={cn(CARD_CLASS, 'space-y-4 p-4 sm:p-6')}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-white">Most watched studios</h2>
            <p className="text-[11px] text-slate-400">Share of your top 3 studios</p>
          </div>
          <span className="shrink-0 rounded-md border border-fuchsia-400/30 bg-fuchsia-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-fuchsia-300">
            RINGS
          </span>
        </div>

        {visibleStudios.length === 0 ? (
          <p className="pt-1 text-sm text-slate-400">
            No cached studio matches yet. Browse Studios in Explore to populate studio data.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {visibleStudios.map((studio, idx) => {
              const r = 28;
              const c = 2 * Math.PI * r;
              const pct = top3StudioTotal > 0 ? Math.round((studio.count / top3StudioTotal) * 100) : 0;
              const len = (pct / 100) * c;
              const color = STUDIO_COLORS[idx % STUDIO_COLORS.length];
              const studioSlug = toStudioSlug(studio.name);
              const studioHref = studioSlug ? `/studios/${encodeURIComponent(studioSlug)}` : '/studios';
              return (
                <Link
                  key={studio.name}
                  href={studioHref}
                  className="flex items-center gap-4 rounded-2xl border border-[#241E3A] bg-[#090811]/80 p-4 transition-colors hover:border-purple-400/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
                >
                  <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                    <svg
                      viewBox="0 0 72 72"
                      className="h-full w-full -rotate-90"
                      role="img"
                      aria-label={`${studio.name}: ${pct}% (${studio.count} titles)`}
                    >
                      <circle
                        cx="36"
                        cy="36"
                        r={r}
                        fill="none"
                        stroke="#1E1833"
                        strokeWidth="7"
                      />
                      <circle
                        cx="36"
                        cy="36"
                        r={r}
                        fill="none"
                        stroke={color}
                        strokeWidth="7"
                        strokeLinecap="round"
                        strokeDasharray={`${len} ${Math.max(0, c - len)}`}
                      />
                    </svg>
                    <span className="absolute font-mono text-xs font-extrabold text-white tabular-nums">
                      {pct}%
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-base font-bold text-white">{studio.name}</div>
                    <div className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                      <strong className="text-white">{studio.count}</strong>{' '}
                      {studio.count === 1 ? 'title' : 'titles'}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
