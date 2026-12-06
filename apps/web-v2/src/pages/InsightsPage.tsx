import { useMemo, useState } from 'react';
import { Card, Tabs } from '../components/ui';
import { useLibrary } from '../hooks/useLibrary';

export function InsightsPage() {
  const { items } = useLibrary();
  const [timeframe, setTimeframe] = useState<'all' | 'year' | '30d'>('all');

  const scopedItems = useMemo(() => {
    if (timeframe === 'all') return items;
    const now = Date.now();
    const cutoff =
      timeframe === '30d'
        ? now - 30 * 24 * 3600 * 1000
        : new Date(new Date().getFullYear(), 0, 1).getTime();
    return items.filter((i) => new Date(i.updated_at).getTime() >= cutoff);
  }, [items, timeframe]);

  const stats = useMemo(() => {
    const completed = scopedItems.filter((i) => i.status === 'completed').length;
    const watching = scopedItems.filter((i) => i.status === 'watching').length;
    const plan = scopedItems.filter((i) => i.status === 'plan').length;
    const dropped = scopedItems.filter((i) => i.status === 'dropped').length;
    const episodes = scopedItems.reduce((s, i) => s + (i.next_episode || 0), 0);
    const totalMinutes = episodes * 24;
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    const rated = scopedItems.filter((i) => (i.user_rating || 0) > 0);
    const avgRating = rated.length
      ? (rated.reduce((s, i) => s + Number(i.user_rating || 0), 0) / rated.length).toFixed(1)
      : '0.0';
    const completionRate = scopedItems.length ? Math.round((completed / scopedItems.length) * 100) : 0;
    const xp = completed * 120 + episodes * 10 + rated.length * 25;
    const level = Math.floor(xp / 500) + 1;
    const levelProgress = Math.round(((xp % 500) / 500) * 100);
    return {
      total: scopedItems.length,
      completed,
      watching,
      plan,
      dropped,
      episodes,
      watchTime: `${hours}h ${mins}m`,
      avgRating,
      completionRate,
      xp,
      level,
      levelProgress,
    };
  }, [scopedItems]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Anime Insights</h1>
          <p className="text-xs text-[var(--text-secondary)]">Your personal watching analytics and progression.</p>
        </div>
        <Tabs
          value={timeframe}
          onChange={(v) => setTimeframe(v as typeof timeframe)}
          items={[
            { id: 'all', label: 'All Time' },
            { id: 'year', label: 'This Year' },
            { id: '30d', label: 'Last 30 Days' },
          ]}
        />
      </div>

      {/* Level Card */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--brand-accent)] uppercase">Otaku Rank</p>
            <h2 className="text-lg font-bold">Level {stats.level}</h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">{stats.xp} XP</p>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-accent)] transition-all duration-300"
            style={{ width: `${stats.levelProgress}%` }}
          />
        </div>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Watch Time</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{stats.watchTime}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Episodes</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{stats.episodes}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Avg Rating</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-amber-300">{stats.avgRating}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Completion</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[var(--status-completed)]">{stats.completionRate}%</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Watching</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[var(--status-watching)]">{stats.watching}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Planned</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[var(--status-plan)]">{stats.plan}</p>
        </Card>
      </div>

      {/* Status Breakdown Bars */}
      <Card className="space-y-4">
        <h2 className="text-base font-bold">Status Breakdown</h2>
        <div className="space-y-3">
          {[
            { label: 'Completed', count: stats.completed, color: 'bg-[var(--status-completed)]' },
            { label: 'Watching', count: stats.watching, color: 'bg-[var(--status-watching)]' },
            { label: 'Plan to Watch', count: stats.plan, color: 'bg-[var(--status-plan)]' },
            { label: 'Dropped', count: stats.dropped, color: 'bg-[var(--status-dropped)]' },
          ].map((row) => {
            const pct = stats.total ? Math.round((row.count / stats.total) * 100) : 0;
            return (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-xs tabular-nums">
                  <span className="text-[var(--text-secondary)]">{row.label}</span>
                  <span>
                    {row.count} ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div className={`h-full ${row.color}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
