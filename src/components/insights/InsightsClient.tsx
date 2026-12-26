'use client';

import Link from 'next/link';
import type { InsightsDashboardData } from '@/lib/actions/profile';
import { PageHero } from '@/components/ui/PageHero';

interface InsightsClientProps {
  data: InsightsDashboardData;
}

const FORMAT_COLORS = [
  '#a855f7',
  '#60a5fa',
  '#34d399',
  '#fbbf24',
  '#f472b6',
  '#c084fc',
];

function formatWatchHoursMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hours}h ${mins}m`;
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
    episodeLengths,
    unknownEpisodeLengthCount,
    longestCompleted,
    missingFromSeries,
  } = data;

  const statusItems = [
    { key: 'watching', label: 'Watching', count: statusCounts.watching, color: '#60a5fa' },
    { key: 'plan_to_watch', label: 'Plan to watch', count: statusCounts.plan_to_watch, color: '#fbbf24' },
    { key: 'completed', label: 'Completed', count: statusCounts.completed, color: '#34d399' },
  ];
  const statusSum = statusItems.reduce((sum, s) => sum + s.count, 0);

  const visibleComingUp = comingUp.slice(0, 6);
  const visibleReleaseYears = releaseYears.slice(0, 6);
  const visibleMissing = missingFromSeries.slice(0, 6);

  const formatTotal = topFormats.reduce((sum, f) => sum + f.count, 0);
  const maxStudioCount = Math.max(1, ...topStudios.map((s) => s.count));
  const maxYearCount = Math.max(1, ...visibleReleaseYears.map((y) => y.count));
  const maxLengthCount = Math.max(1, ...episodeLengths.map((l) => l.count));

  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="theme-anime w-full min-w-0 space-y-4 sm:space-y-5">
      <PageHero
        title="Insights"
        subtitle="Your anime library breakdown, watch stats, and what's next."
        kanji="記"
      />

      {/* Row 1: Total tracked, Episodes watched, Watch time, Movies watched */}
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        <div className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-5">
          <p className="truncate text-xs font-medium text-[#a9a5c4] sm:text-[13px]">Total tracked</p>
          <p className="mt-1.5 text-[26px] leading-none font-bold text-[#f2f0fa] tabular-nums sm:mt-2 sm:text-[34px]">
            {totalEntries}
          </p>
          <p className="mt-1.5 text-[11px] text-[#a9a5c4] sm:mt-2 sm:text-xs">anime in your library</p>
        </div>

        <div className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-5">
          <p className="truncate text-xs font-medium text-[#a9a5c4] sm:text-[13px]">Episodes watched</p>
          <p className="mt-1.5 text-[26px] leading-none font-bold text-[#60a5fa] tabular-nums sm:mt-2 sm:text-[34px]">
            {episodesWatched}
          </p>
          <p className="mt-1.5 text-[11px] text-[#a9a5c4] sm:mt-2 sm:text-xs">from completed anime</p>
        </div>

        <div className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-5">
          <p className="truncate text-xs font-medium text-[#a9a5c4] sm:text-[13px]">Watch time</p>
          <p className="mt-1.5 text-[26px] leading-none font-bold text-[#f2f0fa] tabular-nums sm:mt-2 sm:text-[34px]">
            {formatWatchHoursMinutes(watchTimeMinutes)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#a9a5c4] sm:mt-2 sm:text-xs">from completed episodes</p>
        </div>

        <div className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-5">
          <p className="truncate text-xs font-medium text-[#a9a5c4] sm:text-[13px]">Movies watched</p>
          <p className="mt-1.5 text-[26px] leading-none font-bold text-[#34d399] tabular-nums sm:mt-2 sm:text-[34px]">
            {moviesWatched}
          </p>
          <p className="mt-1.5 text-[11px] text-[#a9a5c4] sm:mt-2 sm:text-xs">completed movies only</p>
        </div>
      </div>

      {/* Row 2: Longest anime completed, Completion rate */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
        <section className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
          <h2 className="text-base font-bold text-[#f2f0fa]">Longest anime completed</h2>
          {!longestCompleted ? (
            <p className="mt-4 text-sm text-[#a9a5c4] sm:mt-6">
              Complete an anime with episode counts to see your longest watch.
            </p>
          ) : (
            <Link
              href={`/anime/${longestCompleted.anilistId}`}
              className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#26233b] bg-[#0b0a10] p-3.5 transition-colors hover:border-[#a855f7]/60 sm:gap-4 sm:p-4"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#f2f0fa]">
                  {longestCompleted.title}
                </p>
                <p className="mt-1 text-xs text-[#a9a5c4] tabular-nums">
                  {longestCompleted.episodes} episodes
                  {longestCompleted.totalMinutes > 0
                    ? ` · ${formatWatchHoursMinutes(longestCompleted.totalMinutes)}`
                    : ''}
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-[#34d399]/35 bg-[#34d399]/10 px-3 py-1 text-xs font-semibold text-[#34d399] tabular-nums">
                {longestCompleted.episodes} eps
              </span>
            </Link>
          )}
        </section>

        <section className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
          <h2 className="text-base font-bold text-[#f2f0fa]">Completion rate</h2>
          {totalEntries === 0 ? (
            <p className="mt-4 text-sm text-[#a9a5c4] sm:mt-6">
              No anime tracked yet. Add anime to your library to track your completion rate.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[28px] leading-none font-bold text-[#34d399] tabular-nums sm:text-[34px]">
                  {completionPercent}%
                </p>
                <p className="text-xs text-[#a9a5c4] tabular-nums">
                  {completedCount} of {totalEntries} completed
                </p>
              </div>
              <div
                className="h-2.5 w-full overflow-hidden rounded-full bg-[#221f36]"
                role="progressbar"
                aria-valuenow={completionPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Completion rate: ${completionPercent}%`}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${completionPercent > 0 ? Math.max(4, completionPercent) : 0}%`,
                    background: 'linear-gradient(90deg, #7c3aed, #34d399)',
                  }}
                />
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Library status (counts only), Coming up for you */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
        <section className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#f2f0fa]">Library status</h2>
            <Link
              href="/library"
              className="text-xs font-semibold text-[#c4b5fd] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
            >
              Open Library
            </Link>
          </div>

          {totalEntries === 0 || statusSum === 0 ? (
            <div className="mt-6 space-y-3">
              <p className="text-sm text-[#a9a5c4]">
                No anime in your library yet. Start tracking shows to see your status breakdown.
              </p>
              <Link
                href="/explore"
                className="inline-flex items-center rounded-[12px] bg-[linear-gradient(135deg,#a855f7,#7c3aed)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
              >
                Open Explore
              </Link>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              <div
                className="flex h-[14px] w-full gap-[3px] overflow-hidden rounded-full bg-[#1d1b2c]"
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

              <ul className="space-y-2.5">
                {statusItems.map((s) => (
                  <li key={s.key} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2.5 text-[#f2f0fa]">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <span>{s.label}</span>
                    </span>
                    <span className="font-semibold text-[#a9a5c4] tabular-nums">{s.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#f2f0fa]">Coming up for you</h2>
            <Link
              href="/calendar"
              className="shrink-0 text-xs font-semibold text-[#c4b5fd] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
            >
              Calendar
            </Link>
          </div>

          {visibleComingUp.length === 0 ? (
            <p className="mt-4 text-sm text-[#a9a5c4] sm:mt-6">
              No upcoming episodes, followed premieres, or dub watches right now.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#26233b]">
              {visibleComingUp.map((item) => (
                <li key={`${item.kind}-${item.anilistId}`}>
                  <Link
                    href={`/anime/${item.anilistId}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs transition-colors hover:text-white"
                  >
                    <span className="min-w-0 flex-1 truncate font-medium text-[#f2f0fa]">
                      {item.title}
                    </span>
                    <span className="max-w-[48%] shrink-0 truncate rounded-full border border-[#3a2a63] bg-[#0b0a10] px-2.5 py-0.5 text-[11px] font-medium text-[#c4b5fd] tabular-nums">
                      {item.label}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Row 4: Top genres (bar width = titles with genre / total tracked), Formats */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
        <section className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
          <h2 className="text-base font-bold text-[#f2f0fa]">Top genres</h2>
          {topGenres.length === 0 ? (
            <p className="mt-6 text-sm text-[#a9a5c4]">
              No genre data yet. Add anime to your library to see your top genres.
            </p>
          ) : (
            <div className="mt-5 space-y-3.5">
              {topGenres.map((genre) => {
                const widthPct =
                  totalEntries > 0 ? Math.max(4, (genre.count / totalEntries) * 100) : 0;
                return (
                  <div key={genre.name} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-[#f2f0fa]">{genre.name}</span>
                      <span className="shrink-0 text-[#a9a5c4] tabular-nums">
                        {genre.count} {genre.count === 1 ? 'title' : 'titles'} · {genre.percent}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#221f36]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${widthPct}%`,
                          background: 'linear-gradient(90deg, #7c3aed, #c026d3)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
          <h2 className="text-base font-bold text-[#f2f0fa]">Formats</h2>
          {formatTotal === 0 ? (
            <p className="mt-4 text-sm text-[#a9a5c4] sm:mt-6">No anime formats recorded yet.</p>
          ) : (
            <div className="mt-5 flex items-center gap-4 sm:gap-6">
              <div className="relative h-[104px] w-[104px] shrink-0 sm:h-[120px] sm:w-[120px]">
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
                    r={radius}
                    fill="none"
                    stroke="#221f36"
                    strokeWidth="16"
                  />
                  {(() => {
                    let offset = 0;
                    return topFormats.map((fmt, idx) => {
                      const ratio = fmt.count / formatTotal;
                      const dash = ratio * circumference;
                      const dashOffset = -offset;
                      offset += dash;
                      return (
                        <circle
                          key={fmt.name}
                          cx="60"
                          cy="60"
                          r={radius}
                          fill="none"
                          stroke={FORMAT_COLORS[idx % FORMAT_COLORS.length]}
                          strokeWidth="16"
                          strokeDasharray={`${dash} ${circumference}`}
                          strokeDashoffset={dashOffset}
                        />
                      );
                    });
                  })()}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="text-xl font-bold text-[#f2f0fa] tabular-nums">
                    {formatTotal}
                  </span>
                </div>
              </div>

              <ul className="min-w-0 flex-1 space-y-2">
                {topFormats.map((fmt, idx) => (
                  <li key={fmt.name} className="flex items-center justify-between gap-3 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-[#f2f0fa]">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: FORMAT_COLORS[idx % FORMAT_COLORS.length] }}
                      />
                      <span className="truncate">{fmt.name}</span>
                    </span>
                    <span className="shrink-0 font-semibold text-[#a9a5c4] tabular-nums">
                      {fmt.count}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Row 5: Episode length (excl. movies: 1, 2-13, 14-26, 27+; unknown separate), Anime by release year, Missing from your series */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-3">
        <section className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
          <h2 className="text-base font-bold text-[#f2f0fa]">Episode length</h2>
          {episodeLengths.length === 0 && unknownEpisodeLengthCount === 0 ? (
            <p className="mt-6 text-sm text-[#a9a5c4]">
              No non-movie anime in your library yet.
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {episodeLengths.length === 0 ? (
                <p className="text-sm text-[#a9a5c4]">
                  No known episode counts for your non-movie anime yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {episodeLengths.map((len) => (
                    <div key={len.label} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#f2f0fa]">{len.label} eps</span>
                        <span className="text-[#a9a5c4] tabular-nums">
                          {len.count} {len.count === 1 ? 'title' : 'titles'}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#221f36]">
                        <div
                          className="h-full rounded-full bg-[#34d399]"
                          style={{
                            width: `${len.count > 0 ? Math.max(6, Math.round((len.count / maxLengthCount) * 100)) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {unknownEpisodeLengthCount > 0 && (
                <p className="border-t border-[#26233b] pt-3 text-xs text-[#a9a5c4] tabular-nums">
                  Unknown episode count: {unknownEpisodeLengthCount}{' '}
                  {unknownEpisodeLengthCount === 1 ? 'title' : 'titles'}
                </p>
              )}
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
          <h2 className="text-base font-bold text-[#f2f0fa]">Anime by release year</h2>
          {visibleReleaseYears.length === 0 ? (
            <p className="mt-6 text-sm text-[#a9a5c4]">No release year data recorded yet.</p>
          ) : (
            <div className="mt-5 space-y-3">
              {visibleReleaseYears.map((y) => (
                <div key={y.year} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#f2f0fa] tabular-nums">{y.year}</span>
                    <span className="text-[#a9a5c4] tabular-nums">
                      {y.count} {y.count === 1 ? 'title' : 'titles'}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#221f36]">
                    <div
                      className="h-full rounded-full bg-[#60a5fa]"
                      style={{
                        width: `${Math.max(8, Math.round((y.count / maxYearCount) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
          <h2 className="text-base font-bold text-[#f2f0fa]">Missing from your series</h2>
          {visibleMissing.length === 0 ? (
            <p className="mt-4 text-sm text-[#a9a5c4] sm:mt-6">
              No unwatched released seasons or movies found for your started series.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#26233b]">
              {visibleMissing.map((item) => (
                <li key={item.anilistId}>
                  <Link
                    href={`/anime/${item.anilistId}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs transition-colors hover:text-white"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-[#f2f0fa]">{item.title}</p>
                      <p className="truncate text-[11px] text-[#7a76a0]">{item.seriesTitle}</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-[#26233b] bg-[#0b0a10] px-2.5 py-0.5 text-[11px] text-[#c4b5fd] tabular-nums">
                      {item.format || 'TV'}
                      {item.year ? ` · ${item.year}` : ''}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Row 6: Most watched studios, full width */}
      <section className="min-w-0 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
        <h2 className="text-base font-bold text-[#f2f0fa]">Most watched studios</h2>
        {topStudios.length === 0 ? (
          <p className="mt-6 text-sm text-[#a9a5c4]">
            No cached studio matches yet. Browse Studios in Explore to populate studio data.
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-3.5 sm:grid-cols-2">
            {topStudios.map((studio) => (
              <div key={studio.name} className="min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-[#f2f0fa]">{studio.name}</span>
                  <span className="shrink-0 text-[#a9a5c4] tabular-nums">
                    {studio.count} {studio.count === 1 ? 'title' : 'titles'}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#221f36]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(8, Math.round((studio.count / maxStudioCount) * 100))}%`,
                      background: 'linear-gradient(90deg, #7c3aed, #c026d3)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
