import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimeCard } from '../components/anime/AnimeCard';
import { Skeleton, Tabs, useToast } from '../components/ui';
import { useLibrary } from '../hooks/useLibrary';
import { useUserAccount } from '../hooks/useUserAccount';
import { animeApi, getAnimePoster, getAnimeTitle } from '../lib/api';

const SEASONS = ['winter', 'spring', 'summer', 'fall'] as const;

export function SeasonalPage() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const [tab, setTab] = useState<'season' | 'airing' | 'upcoming' | 'top'>('season');
  const [year, setYear] = useState(currentYear);
  const [season, setSeason] = useState<string>(SEASONS[Math.floor(now.getMonth() / 3)] || 'winter');

  const { items: library, upsertAnime } = useLibrary();
  const { settings } = useUserAccount();
  const { showToast } = useToast();

  const query = useQuery({
    queryKey: ['seasonal', tab, year, season],
    queryFn: () => {
      if (tab === 'airing') return animeApi.getAiring(24);
      if (tab === 'upcoming') return animeApi.getUpcoming(1, 24);
      if (tab === 'top') return animeApi.getTop(1, 24);
      return animeApi.getSeasonal(year, season, 1);
    },
  });

  const libraryMap = useMemo(() => new Map(library.map((i) => [i.mal_id, i])), [library]);
  const years = Array.from({ length: 8 }, (_, i) => currentYear + 1 - i);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Seasonal Browser</h1>
          <p className="text-xs text-[var(--text-secondary)]">Browse airing, upcoming, and top-rated anime by season.</p>
        </div>

        <Tabs
          value={tab}
          onChange={(v) => setTab(v as typeof tab)}
          items={[
            { id: 'season', label: 'By Season' },
            { id: 'airing', label: 'Airing' },
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'top', label: 'Top' },
          ]}
        />
      </div>

      {tab === 'season' && (
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Season year"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-white"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-1.5">
            {SEASONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSeason(s)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                  season === s
                    ? 'border-[var(--border-active)] bg-[var(--brand-primary)] text-white'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {query.isLoading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[3/4] w-full" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {(query.data?.data ?? []).map((anime) => (
            <AnimeCard
              key={anime.mal_id}
              anime={anime}
              followed={libraryMap.get(anime.mal_id)}
              titleLang={settings?.title_lang || 'english'}
              dataSaver={Boolean(settings?.data_saver)}
              onQuickAdd={(a) =>
                upsertAnime.mutate(
                  {
                    mal_id: a.mal_id,
                    title: getAnimeTitle(a, settings?.title_lang || 'english'),
                    image: getAnimePoster(a, Boolean(settings?.data_saver)),
                    status: settings?.default_status || 'plan',
                    total_episodes: a.episodes || 0,
                    is_airing: Boolean(a.airing),
                  },
                  { onSuccess: () => showToast('Added to library', 'success') },
                )
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
