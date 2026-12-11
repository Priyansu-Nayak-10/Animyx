'use client';

import Link from 'next/link';
import type { ProfileStatsData } from '@/lib/actions/profile';

interface OverviewTabProps {
  data: ProfileStatsData;
}

export function OverviewTab({ data }: OverviewTabProps) {
  const {
    totalEntries,
    completedCount,
    meanRating,
    ratedCount,
    statusCounts,
    topGenres,
  } = data;

  const statusItems = [
    {
      key: 'watching',
      label: 'Watching',
      count: statusCounts.watching,
      color: '#60a5fa',
    },
    {
      key: 'plan_to_watch',
      label: 'Plan to watch',
      count: statusCounts.plan_to_watch,
      color: '#fbbf24',
    },
    {
      key: 'completed',
      label: 'Completed',
      count: statusCounts.completed,
      color: '#34d399',
    },
  ];

  const statusSum = statusItems.reduce((sum, s) => sum + s.count, 0);

  return (
    <div className="space-y-5">
      {/* Four Stat Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-5">
          <p className="text-[13px] font-medium text-[#a9a5c4]">Total tracked</p>
          <p className="mt-2 text-[34px] leading-none font-bold text-[#f2f0fa] tabular-nums">
            {totalEntries}
          </p>
          <p className="mt-2 text-xs text-[#a9a5c4]">anime in your library</p>
        </div>

        <div className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-5">
          <p className="text-[13px] font-medium text-[#a9a5c4]">Completed</p>
          <p className="mt-2 text-[34px] leading-none font-bold text-[#34d399] tabular-nums">
            {completedCount}
          </p>
          <p className="mt-2 text-xs text-[#a9a5c4]">of {totalEntries} tracked</p>
        </div>

        <div className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-5">
          <p className="text-[13px] font-medium text-[#a9a5c4]">Mean score</p>
          <p className="mt-2 text-[34px] leading-none font-bold text-[#fbbf24] tabular-nums">
            {meanRating !== null ? meanRating.toFixed(1) : '—'}
          </p>
          <p className="mt-2 text-xs text-[#a9a5c4]">
            {meanRating !== null ? 'average user rating' : 'Rate an anime to see this'}
          </p>
        </div>

        <div className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-5">
          <p className="text-[13px] font-medium text-[#a9a5c4]">Rated</p>
          <p className="mt-2 text-[34px] leading-none font-bold text-[#c4b5fd] tabular-nums">
            {ratedCount}
          </p>
          <p className="mt-2 text-xs text-[#a9a5c4]">of {totalEntries} tracked</p>
        </div>
      </div>

      {/* Two Equal Cards Side by Side */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Library Status Card */}
        <section className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-6">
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
                href="/discover"
                className="inline-flex items-center rounded-[12px] bg-[linear-gradient(135deg,#a855f7,#7c3aed)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
              >
                Explore Discover
              </Link>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              {/* Segmented 14px bar */}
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

              {/* Legend */}
              <ul className="space-y-2.5">
                {statusItems.map((s) => (
                  <li
                    key={s.key}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="flex items-center gap-2.5 text-[#f2f0fa]">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <span>{s.label}</span>
                    </span>
                    <span className="font-semibold text-[#f2f0fa] tabular-nums">
                      {s.count}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Top Genres Card */}
        <section className="rounded-[20px] border border-[#26233b] bg-[#14131c] p-6">
          <h2 className="text-base font-bold text-[#f2f0fa]">Top genres</h2>

          {totalEntries === 0 || topGenres.length === 0 ? (
            <div className="mt-6 space-y-3">
              <p className="text-sm text-[#a9a5c4]">
                Add anime to your library to uncover your top genres.
              </p>
              <Link
                href="/discover"
                className="inline-flex items-center rounded-[12px] bg-[linear-gradient(135deg,#a855f7,#7c3aed)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
              >
                Explore Discover
              </Link>
            </div>
          ) : (
            <div className="mt-5 space-y-3.5">
              {topGenres.map((genre) => (
                <div key={genre.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#f2f0fa]">{genre.name}</span>
                    <span className="text-[#a9a5c4] tabular-nums">{genre.percent}%</span>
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
      </div>
    </div>
  );
}
