'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Anime } from '@/lib/anilist/types';
import type { DubStatus } from '@/lib/dubs/mydublist';
import { getHomeRecommendationsAction } from '@/lib/actions/recommendations';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { ErrorState } from '@/components/ui/ErrorState';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { SectionHeader } from './SectionHeader';

export function HomeRecommended() {
  const { user, entries } = useLibrary();
  const [recs, setRecs] = useState<Anime[]>([]);
  const [dubStatuses, setDubStatuses] = useState<Record<number, DubStatus> | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const { completedIds, libraryIds } = useMemo(() => {
    const completed = Array.from(entries.values())
      .filter((e) => e.status === 'completed')
      .sort((a, b) =>
        (b.completed_at ?? b.updated_at).localeCompare(a.completed_at ?? a.updated_at),
      )
      .slice(0, 10)
      .map((e) => e.anilist_id);

    const allIds = Array.from(entries.keys());
    return { completedIds: completed, libraryIds: allIds };
  }, [entries]);

  const eligible = Boolean(user && completedIds.length >= 3);

  useEffect(() => {
    if (!eligible) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setError(null);
      setLoading(true);
    }, 0);
    void getHomeRecommendationsAction(completedIds, libraryIds)
      .then((res) => {
        if (!cancelled) {
          if (res.error) {
            setError(res.error);
            setRecs([]);
            setDubStatuses(undefined);
          } else {
            setError(null);
            setRecs((res.data ?? []).slice(0, 6));
            setDubStatuses(res.dubStatuses);
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Can’t reach recommendations right now.');
          setRecs([]);
          setDubStatuses(undefined);
        }
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [eligible, completedIds, libraryIds, retryKey]);

  if (!eligible) return null;
  if (loading) return <AnimeRowSkeleton count={6} />;
  if (error) {
    return (
      <section className="space-y-4">
        <SectionHeader
          title="Recommended for you"
          subtitle="Based on your Completed list."
          href="/profile"
          linkLabel="View all"
        />
        <ErrorState
          title="Could not load recommendations"
          message={error}
          onRetry={() => setRetryKey((k) => k + 1)}
        />
      </section>
    );
  }
  if (recs.length === 0) return null;

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Recommended for you"
        subtitle="Based on your Completed list."
        href="/profile"
        linkLabel="View all"
      />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {recs.map((anime, idx) => (
          <AnimeCard
            key={anime.id}
            anime={anime}
            index={idx}
            metaMode="genre"
            initialDubStatus={anime.malId ? dubStatuses?.[anime.malId] : undefined}
          />
        ))}
      </div>
    </section>
  );
}
