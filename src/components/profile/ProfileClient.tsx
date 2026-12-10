'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Compass, LogOut, Sparkles } from 'lucide-react';
import type { ProfileStatsData } from '@/lib/actions/profile';
import { updateUsernameAction } from '@/lib/actions/profile';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useToast } from '@/components/ui/Toast';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { SettingsClient, type SettingsInitialData } from '@/components/settings/SettingsClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { ProfileHero } from './ProfileHero';
import { ProfileTabs, type ProfileTabKey } from './ProfileTabs';

type ProfileTab = ProfileTabKey;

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
  const { user, signOut } = useLibrary();
  const [signingOut, setSigningOut] = useState(false);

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

  return (
    <div className="space-y-6">
      {/* Scoped Profile Header Block */}
      <div className="theme-anime">
        <ProfileHero
          displayName={displayName}
          initial={initial}
          level={initialData.level}
          xp={initialData.xp}
          nextLevelXp={initialData.nextLevelXp}
          xpPct={xpPct}
          editingName={editingName}
          draftName={draftName}
          savingName={savingName}
          onStartEdit={() => {
            setDraftName(username);
            setEditingName(true);
          }}
          onDraftChange={setDraftName}
          onSaveName={handleSaveUsername}
          onCancelEdit={() => {
            setEditingName(false);
            setDraftName(username);
          }}
        />

        <ProfileTabs
          activeTab={activeTab}
          onChange={(tab) => router.replace(`/profile?tab=${tab}`, { scroll: false })}
        />
      </div>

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
      {/* Mobile-only Sign out button (desktop has it in the left rail) */}
      {user && (
        <div className="pt-2 md:hidden">
          <button
            type="button"
            disabled={signingOut}
            onClick={async () => {
              if (signingOut) return;
              setSigningOut(true);
              try {
                await signOut();
              } finally {
                setSigningOut(false);
              }
            }}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-muted transition-colors hover:border-[#fda4af]/40 hover:bg-[rgba(251,113,133,0.12)] hover:text-[#fda4af] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] disabled:opacity-50 cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
          </button>
        </div>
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
