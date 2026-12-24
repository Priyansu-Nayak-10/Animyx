'use client';

import type { ProfileStatsData } from '@/lib/actions/profile';
import { cn } from '@/lib/utils';

interface InsightsTabProps {
  data: ProfileStatsData;
}

const FORMAT_COLORS = [
  '#a855f7', // accent purple
  '#60a5fa', // blue
  '#34d399', // emerald
  '#fbbf24', // amber
  '#f472b6', // pink
  '#c084fc', // light violet
];

function formatWatchHoursMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hours}h ${mins}m`;
}

export function InsightsTab({ data }: InsightsTabProps) {
  const {
    totalEntries,
    completedCount,
    ratedCount,
    episodesWatched,
    watchTimeMinutes,
    topGenres,
    topFormats,
    scoreDistribution,
    topStudios,
  } = data;

  const hasStudios = topStudios.length > 0;
  const completionRate =
    totalEntries > 0 ? `${Math.round((completedCount / totalEntries) * 100)}%` : '—';

  const formatTotal = topFormats.reduce((sum, f) => sum + f.count, 0);
  const maxScoreCount = Math.max(1, ...scoreDistribution.map((s) => s.count));
  const maxStudioCount = Math.max(1, ...topStudios.map((s) => s.count));

  // SVG Donut geometry
  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="space-y-5">
      {/* Stat Cards Row */}
      <div
        className={cn(
          'grid grid-cols-1 gap-5 sm:grid-cols-2',
          hasStudios ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
        )}
      >
        <div className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-5">
          <p className="text-[13px] font-medium text-[#a9a5c4]">Episodes watched</p>
          <p className="mt-2 text-[34px] leading-none font-bold text-[#60a5fa] tabular-nums">
            {episodesWatched}
          </p>
          <p className="mt-2 text-xs text-[#a9a5c4]">from completed anime</p>
        </div>

        <div className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-5">
          <p className="text-[13px] font-medium text-[#a9a5c4]">Watch time</p>
          <p className="mt-2 text-[34px] leading-none font-bold text-[#f2f0fa] tabular-nums">
            {formatWatchHoursMinutes(watchTimeMinutes)}
          </p>
          <p className="mt-2 text-xs text-[#a9a5c4]">from completed episodes</p>
        </div>

        <div className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-5">
          <p className="text-[13px] font-medium text-[#a9a5c4]">Completion rate</p>
          <p className="mt-2 text-[34px] leading-none font-bold text-[#34d399] tabular-nums">
            {completionRate}
          </p>
          <p className="mt-2 text-xs text-[#a9a5c4]">
            {completedCount} of {totalEntries} tracked
          </p>
        </div>

        {hasStudios && (
          <div className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-5">
            <p className="text-[13px] font-medium text-[#a9a5c4]">Top studio</p>
            <p className="mt-2 line-clamp-2 text-[26px] leading-tight font-bold text-[#fbbf24]">
              {topStudios[0].name}
            </p>
            <p className="mt-2 text-xs text-[#a9a5c4]">most titles in your library</p>
          </div>
        )}
      </div>

      {/* Top Genres (1.5fr) + Formats Donut (1fr) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.5fr_1fr]">
        <section className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-6">
          <h2 className="text-base font-bold text-[#f2f0fa]">Top genres</h2>

          {topGenres.length === 0 ? (
            <p className="mt-6 text-sm text-[#a9a5c4]">
              No genre data yet. Add anime to your library to see your top genres.
            </p>
          ) : (
            <div className="mt-5 space-y-3.5">
              {topGenres.map((genre) => (
                <div key={genre.name} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#f2f0fa]">{genre.name}</span>
                    <span className="text-[#a9a5c4] tabular-nums">
                      {genre.count} {genre.count === 1 ? 'title' : 'titles'} · {genre.percent}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#221f36]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, genre.percent)}%`,
                        background: 'linear-gradient(90deg, #7c3aed, #c026d3)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-6">
          <h2 className="text-base font-bold text-[#f2f0fa]">Formats</h2>

          {formatTotal === 0 ? (
            <p className="mt-6 text-sm text-[#a9a5c4]">
              No anime formats recorded yet.
            </p>
          ) : (
            <div className="mt-5 flex flex-wrap items-center gap-6">
              <div className="relative h-[120px] w-[120px] shrink-0">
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

              <ul className="min-w-[160px] flex-1 space-y-2">
                {topFormats.map((fmt, idx) => (
                  <li
                    key={fmt.name}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="flex items-center gap-2 text-[#f2f0fa]">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: FORMAT_COLORS[idx % FORMAT_COLORS.length],
                        }}
                      />
                      <span>{fmt.name}</span>
                    </span>
                    <span className="font-semibold text-[#a9a5c4] tabular-nums">
                      {fmt.count}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Score Distribution + Conditional Top Studios */}
      <div
        className={cn(
          'grid grid-cols-1 gap-5',
          hasStudios && 'lg:grid-cols-[1.5fr_1fr]',
        )}
      >
        <section className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#f2f0fa]">Score distribution</h2>
            {ratedCount > 0 && (
              <span className="text-xs text-[#a9a5c4] tabular-nums">
                {ratedCount} rated
              </span>
            )}
          </div>

          <div
            className="mt-6 grid grid-cols-10 items-end gap-1 sm:gap-2"
            style={{ height: '140px' }}
          >
            {scoreDistribution.map((bucket) => {
              const pct =
                ratedCount > 0 && bucket.count > 0
                  ? Math.max(10, Math.round((bucket.count / maxScoreCount) * 100))
                  : 0;
              return (
                <div
                  key={bucket.score}
                  className="flex h-full flex-col items-center justify-end gap-1.5"
                >
                  <span className="text-[11px] font-semibold text-[#a9a5c4] tabular-nums">
                    {bucket.count > 0 ? bucket.count : ''}
                  </span>
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className="w-full rounded-t-md transition-all"
                      style={{
                        height: pct > 0 ? `${pct}%` : '4px',
                        background:
                          pct > 0
                            ? 'linear-gradient(180deg, #a855f7, #7c3aed)'
                            : '#26233b',
                      }}
                      title={`Score ${bucket.score}: ${bucket.count} anime`}
                    />
                  </div>
                  <span className="text-xs font-medium text-[#a9a5c4] tabular-nums">
                    {bucket.score}
                  </span>
                </div>
              );
            })}
          </div>

          {ratedCount === 0 && (
            <p className="mt-4 text-xs text-[#a9a5c4]">
              No ratings yet. Rate an anime to see how your scores spread.
            </p>
          )}
        </section>

        {hasStudios && (
          <section className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-6">
            <h2 className="text-base font-bold text-[#f2f0fa]">Top studios</h2>
            <div className="mt-5 space-y-3.5">
              {topStudios.slice(0, 5).map((studio) => {
                const widthPct = Math.max(
                  8,
                  Math.round((studio.count / maxStudioCount) * 100),
                );
                return (
                  <div key={studio.name} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-[#f2f0fa]">
                        {studio.name}
                      </span>
                      <span className="shrink-0 text-[#a9a5c4] tabular-nums">
                        {studio.count} {studio.count === 1 ? 'title' : 'titles'}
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
          </section>
        )}
      </div>
    </div>
  );
}
