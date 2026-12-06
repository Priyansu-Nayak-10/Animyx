import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Compass, RotateCcw, Search } from 'lucide-react';
import { AnimeCard } from '../components/anime/AnimeCard';
import { Button, Card, EmptyState, Skeleton, useToast } from '../components/ui';
import { useLibrary } from '../hooks/useLibrary';
import { useUserAccount } from '../hooks/useUserAccount';
import { animeApi, getAnimePoster, getAnimeTitle } from '../lib/api';

const GENRES = [
  { id: '1', name: 'Action' },
  { id: '2', name: 'Adventure' },
  { id: '4', name: 'Comedy' },
  { id: '8', name: 'Drama' },
  { id: '10', name: 'Fantasy' },
  { id: '22', name: 'Romance' },
  { id: '24', name: 'Sci-Fi' },
  { id: '7', name: 'Mystery' },
  { id: '37', name: 'Supernatural' },
  { id: '30', name: 'Sports' },
];

export function DiscoverPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { items: library, upsertAnime } = useLibrary();
  const { settings } = useUserAccount();
  const { showToast } = useToast();

  const q = searchParams.get('q') || '';
  const genre = searchParams.get('genre') || '';
  const type = searchParams.get('type') || '';
  const episodes = searchParams.get('episodes') || '';
  const sort = searchParams.get('sort') || 'most_viewed';
  const page = Number(searchParams.get('page') || '1');

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.set('page', '1');
    setSearchParams(next);
  };

  const queryParams = useMemo(() => {
    const params: Record<string, string> = { page: String(page), limit: '24' };
    if (q.trim()) params.q = q.trim();
    if (genre) params.genres = genre;
    if (type) params.type = type;

    if (sort === 'ratings') {
      params.order_by = 'score';
      params.sort = 'desc';
    } else if (sort === 'name_az') {
      params.order_by = 'title';
      params.sort = 'asc';
    } else if (sort === 'episodes') {
      params.order_by = 'episodes';
      params.sort = 'desc';
    } else {
      params.order_by = 'members';
      params.sort = 'desc';
    }

    if (episodes === 'lt12') params.max_episodes = '11';
    else if (episodes === '12_24') {
      params.min_episodes = '12';
      params.max_episodes = '24';
    } else if (episodes === '24p') {
      params.min_episodes = '24';
    }
    return params;
  }, [q, genre, type, episodes, sort, page]);

  const { data, isLoading } = useQuery({
    queryKey: ['discover', queryParams],
    queryFn: () => animeApi.search(queryParams),
  });

  const libraryMap = useMemo(() => new Map(library.map((i) => [i.mal_id, i])), [library]);
  const results = data?.data ?? [];
  const hasNext = Boolean(data?.pagination?.has_next_page);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Discover Anime</h1>
          <p className="text-xs text-[var(--text-secondary)]">Search by title, genre, format, and episode length.</p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
          onClick={() => setSearchParams({})}
        >
          Reset Filters
        </Button>
      </div>

      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={q}
            onChange={(e) => updateParam('q', e.target.value)}
            placeholder="Search anime title..."
            className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm text-white placeholder:text-[var(--text-muted)] focus:border-[var(--border-active)]"
          />
        </div>

        <select
          aria-label="Filter by genre"
          value={genre}
          onChange={(e) => updateParam('genre', e.target.value)}
          className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-white"
        >
          <option value="">All Genres</option>
          {GENRES.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by type"
          value={type}
          onChange={(e) => updateParam('type', e.target.value)}
          className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-white"
        >
          <option value="">All Formats</option>
          <option value="tv">TV</option>
          <option value="movie">Movie</option>
          <option value="ova">OVA</option>
          <option value="ona">ONA</option>
          <option value="special">Special</option>
        </select>

        <select
          aria-label="Sort results"
          value={sort}
          onChange={(e) => updateParam('sort', e.target.value)}
          className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-white"
        >
          <option value="most_viewed">Most Popular</option>
          <option value="ratings">Highest Rated</option>
          <option value="name_az">Title A–Z</option>
          <option value="episodes">Most Episodes</option>
        </select>
      </Card>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[3/4] w-full" />
          ))}
        </div>
      ) : results.length === 0 ? (
        <EmptyState
          icon={<Compass className="h-8 w-8" />}
          title="No anime matched"
          description="Try clearing a filter or searching for another keyword."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {results.map((anime) => (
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

          <div className="flex items-center justify-center gap-3 pt-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => updateParam('page', String(page - 1))}
            >
              Previous
            </Button>
            <span className="text-xs text-[var(--text-secondary)] tabular-nums">Page {page}</span>
            <Button
              size="sm"
              variant="secondary"
              disabled={!hasNext}
              onClick={() => updateParam('page', String(page + 1))}
            >
              Next
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
