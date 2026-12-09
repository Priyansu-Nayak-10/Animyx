'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BarChart3,
  Check,
  Compass,
  Edit3,
  Settings,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { ProfileStatsData } from '@/lib/actions/profile';
import { updateUsernameAction } from '@/lib/actions/profile';
import { useToast } from '@/components/ui/Toast';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { SettingsClient, type SettingsInitialData } from '@/components/settings/SettingsClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';

type ProfileTab = 'overview' | 'insights' | 'settings';

function formatWatchTime(totalMinutes: number): string {
  const totalHours = Math.floor(totalMinutes / 60);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h`;
  return `${hours}h ${totalMinutes % 60}m`;
}

function ProfileContent({
  initialData,
  initialSettings,
}: {
  initialData: ProfileStatsData;
  initialSettings: SettingsInitialData;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const rawTab = searchParams.get('tab');
  const activeTab: ProfileTab =
    rawTab === 'insights' || rawTab === 'settings' ? rawTab : 'overview';

  const [username, setUsername] = useState(initialData.username || '');
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(initialData.username || '');
  const [savingName, setSavingName] = useState(false);

  const displayName = username || initialData.email?.split('@')[0] || 'Otaku';
  const initial = displayName.slice(0, 1).toUpperCase();

  const span = Math.max(1, initialData.nextLevelXp - initialData.currentLevelFloorXp);
  const progressInLevel = Math.max(0, initialData.xp - initialData.currentLevelFloorXp);
  const xpPct = Math.min(100, Math.round((progressInLevel / span) * 100));

  const handleSaveUsername = async (e: FormEvent) => {
    e.preventDefault();
    if (draftName.trim().length < 3) {
      showToast('Username must be at least 3 characters.', 'error');
      return;
    }
    setSavingName(true);
    const res = await updateUsernameAction(draftName);
    setSavingName(false);
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    if (res.username) setUsername(res.username);
    setEditingName(false);
    showToast('Username updated', 'success');
  };

  const tabItems: Array<TabItem<ProfileTab>> = [
    { key: 'overview', label: 'Overview', icon: <User className="h-4 w-4" aria-hidden="true" /> },
    { key: 'insights', label: 'Insights', icon: <BarChart3 className="h-4 w-4" aria-hidden="true" /> },
    { key: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" aria-hidden="true" /> },
  ];

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <section className="rounded-2xl border border-border bg-surface p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="accent-gradient flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-2xl font-bold text-white shadow-lg">
              {initial}
            </div>

            <div className="min-w-0 space-y-1">
              {editingName ? (
                <form onSubmit={handleSaveUsername} className="flex flex-wrap items-center gap-2">
                  <input
                    autoFocus
                    type="text"
                    minLength={3}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    aria-label="Edit username"
                    className="h-11 rounded-xl border border-border bg-bg px-3 text-sm font-semibold text-text"
                  />
                  <button
                    type="submit"
                    disabled={savingName}
                    aria-label="Save username"
                    className="accent-gradient flex min-h-11 min-w-11 items-center justify-center rounded-xl text-white cursor-pointer"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Cancel edit"
                    onClick={() => {
                      setEditingName(false);
                      setDraftName(username);
                    }}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-elevated text-muted cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2">
                  <h1 className="truncate font-heading text-2xl font-bold text-text">{displayName}</h1>
                  <button
                    type="button"
                    aria-label="Edit username"
                    onClick={() => {
                      setDraftName(username);
                      setEditingName(true);
                    }}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-muted hover:bg-elevated hover:text-text cursor-pointer"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                </div>
              )}

              <p className="text-xs font-medium text-accent tabular-nums">
                Level {initialData.level} · {initialData.xp.toLocaleString()} / {initialData.nextLevelXp.toLocaleString()} XP
              </p>
            </div>
          </div>

          <div className="w-full space-y-1.5 sm:max-w-xs">
            <div className="flex justify-between text-[11px] text-muted tabular-nums">
              <span>Level {initialData.level}</span>
              <span>{xpPct}% to Level {initialData.level + 1}</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-elevated">
              <div className="accent-gradient h-full transition-all duration-300" style={{ width: `${xpPct}%` }} />
            </div>
          </div>
        </div>
      </section>

      {/* Shared Tabs */}
      <Tabs
        ariaLabel="Profile sections"
        items={tabItems}
        activeKey={activeTab}
        onChange={(tab) => router.replace(`/profile?tab=${tab}`, { scroll: false })}
      />

      {activeTab === 'settings' ? (
        <SettingsClient initialData={initialSettings} embedded />
      ) : initialData.totalEntries === 0 ? (
        <div className="flex min-h-[38vh] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface p-8 text-center">
          <Compass className="mb-3 h-8 w-8 text-accent" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-text">Your anime journey starts here</h2>
          <p className="mt-1 max-w-md text-sm text-muted">
            Add anime to your library to unlock insights, top genres, your viewer persona, and tailored picks.
          </p>
          <Link
            href="/discover"
            className="accent-gradient mt-5 inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-semibold text-white"
          >
            Explore Discover
          </Link>
        </div>
      ) : activeTab === 'insights' ? (
        <div className="space-y-6">
          {/* Status Counts + Estimated Watch Time (Completed only) */}
          <section aria-label="Status breakdown" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs text-muted">Watching</p>
              <p className="mt-1 font-heading text-2xl font-bold text-status-watching tabular-nums">
                {initialData.statusCounts.watching}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs text-muted">Plan to Watch</p>
              <p className="mt-1 font-heading text-2xl font-bold text-status-plan tabular-nums">
                {initialData.statusCounts.plan_to_watch}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs text-muted">Completed</p>
              <p className="mt-1 font-heading text-2xl font-bold text-status-completed tabular-nums">
                {initialData.statusCounts.completed}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs text-muted">Est. watch time (Completed)</p>
              <p className="mt-1 font-heading text-2xl font-bold text-accent tabular-nums">
                {formatWatchTime(initialData.completedWatchMinutes)}
              </p>
            </div>
          </section>

          <div className="grid gap-6 md:grid-cols-2">
            {/* Top Genres */}
            <section className="rounded-2xl border border-border bg-surface p-6 space-y-4">
              <h2 className="font-heading text-lg font-semibold text-text">Top Genres</h2>
              {initialData.topGenres.length === 0 ? (
                <p className="text-sm text-muted">Genre breakdown will appear once your tracked shows sync.</p>
              ) : (
                <div className="space-y-3">
                  {initialData.topGenres.map((g) => (
                    <div key={g.name} className="space-y-1">
                      <div className="flex justify-between text-xs tabular-nums">
                        <span className="font-medium text-text">{g.name}</span>
                        <span className="text-muted">
                          {g.count} titles · {g.percent}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
                        <div className="accent-gradient h-full" style={{ width: `${g.percent}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Formats & Completed by Year */}
            <div className="space-y-6">
              <section className="rounded-2xl border border-border bg-surface p-6 space-y-3">
                <h2 className="font-heading text-lg font-semibold text-text">Formats</h2>
                <div className="flex flex-wrap gap-2">
                  {initialData.topFormats.map((f) => (
                    <span
                      key={f.name}
                      className="rounded-full border border-border bg-elevated px-3 py-1 text-xs font-medium text-text tabular-nums"
                    >
                      {f.name} · {f.count}
                    </span>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-border bg-surface p-6 space-y-3">
                <h2 className="font-heading text-lg font-semibold text-text">Completed by Year</h2>
                {initialData.completedByYear.length === 0 ? (
                  <p className="text-sm text-muted">No dated completions recorded yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {initialData.completedByYear.map((y) => (
                      <span
                        key={y.year}
                        className="rounded-xl border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-text tabular-nums"
                      >
                        {y.year}: <span className="text-accent">{y.count}</span>
                      </span>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Persona */}
          <section className="rounded-2xl border border-border bg-surface p-6 space-y-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent-pink" aria-hidden="true" />
              <h2 className="font-heading text-lg font-semibold text-text">Anime Persona</h2>
            </div>
            <p className="font-heading text-xl font-bold text-accent">{initialData.persona.title}</p>
            <p className="text-sm text-muted">{initialData.persona.subtitle}</p>
          </section>
        </div>
      ) : (
        <>
          {/* Overview Stats Row */}
          <section aria-label="Library statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs text-muted">Total tracked</p>
              <p className="mt-1 font-heading text-2xl font-bold text-text tabular-nums">
                {initialData.totalEntries.toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs text-muted">Completed</p>
              <p className="mt-1 font-heading text-2xl font-bold text-status-completed tabular-nums">
                {initialData.completedCount}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs text-muted">Mean score</p>
              <p className="mt-1 font-heading text-2xl font-bold text-status-plan tabular-nums">
                {initialData.meanRating !== null ? initialData.meanRating.toFixed(1) : '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs text-muted">Rated</p>
              <p className="mt-1 font-heading text-2xl font-bold text-accent tabular-nums">
                {initialData.ratedCount}
              </p>
            </div>
          </section>

          {/* Persona & Top Genres */}
          <div className="grid gap-6 md:grid-cols-2">
            <section className="rounded-2xl border border-border bg-surface p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-accent-pink" aria-hidden="true" />
                <h2 className="font-heading text-lg font-semibold text-text">Anime Persona</h2>
              </div>
              <p className="font-heading text-xl font-bold text-accent">{initialData.persona.title}</p>
              <p className="text-sm text-muted">{initialData.persona.subtitle}</p>
            </section>

            <section className="rounded-2xl border border-border bg-surface p-6 space-y-4">
              <h2 className="font-heading text-lg font-semibold text-text">Top Genres</h2>
              {initialData.topGenres.length === 0 ? (
                <p className="text-sm text-muted">Genre breakdown will appear once your tracked shows sync.</p>
              ) : (
                <div className="space-y-3">
                  {initialData.topGenres.map((g) => (
                    <div key={g.name} className="space-y-1">
                      <div className="flex justify-between text-xs tabular-nums">
                        <span className="font-medium text-text">{g.name}</span>
                        <span className="text-muted">{g.percent}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
                        <div className="accent-gradient h-full" style={{ width: `${g.percent}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Recommendations */}
          {initialData.recommendations.length > 0 && (
            <section className="space-y-4">
              <div>
                <h2 className="font-heading text-xl font-bold text-text">Recommended For You</h2>
                <p className="text-sm text-muted">Based on your top-rated anime.</p>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {initialData.recommendations.map((anime, idx) => (
                  <AnimeCard key={anime.id} anime={anime} index={idx} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export function ProfileClient({
  initialData,
  initialSettings,
}: {
  initialData: ProfileStatsData;
  initialSettings: SettingsInitialData;
}) {
  return (
    <Suspense fallback={<AnimeRowSkeleton count={6} />}>
      <ProfileContent initialData={initialData} initialSettings={initialSettings} />
    </Suspense>
  );
}
