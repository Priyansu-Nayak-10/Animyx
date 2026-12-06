import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Flame, Play, Sparkles, Trophy } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Skeleton, useToast } from '../components/ui';
import { useLibrary } from '../hooks/useLibrary';
import { useNotifications } from '../hooks/useNotifications';
import { useUserAccount } from '../hooks/useUserAccount';
import { animeApi, getAnimePoster, getAnimeTitle } from '../lib/api';

export function DashboardPage() {
  const { items: library, upsertAnime } = useLibrary();
  const { items: notifications } = useNotifications();
  const { settings } = useUserAccount();
  const { showToast } = useToast();

  const titleLang = settings?.title_lang || 'english';
  const dataSaver = Boolean(settings?.data_saver);

  const airingQuery = useQuery({
    queryKey: ['dashboard-airing'],
    queryFn: () => animeApi.getAiring(10),
  });

  const upcomingQuery = useQuery({
    queryKey: ['dashboard-upcoming'],
    queryFn: () => animeApi.getUpcoming(1, 8),
  });

  const slides = airingQuery.data?.data?.slice(0, 6) ?? [];
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    if (slides.length <= 1) return;
    const id = window.setInterval(() => setSlideIdx((i) => (i + 1) % slides.length), 6000);
    return () => window.clearInterval(id);
  }, [slides.length]);

  const currentSlide = slides[slideIdx];
  const libraryMap = useMemo(() => new Map(library.map((i) => [i.mal_id, i])), [library]);

  const stats = useMemo(() => {
    const watching = library.filter((i) => i.status === 'watching').length;
    const completed = library.filter((i) => i.status === 'completed').length;
    const plan = library.filter((i) => i.status === 'plan').length;
    const episodes = library.reduce((sum, i) => sum + (i.next_episode || 0), 0);
    const rated = library.filter((i) => (i.user_rating || 0) > 0).length;
    const xp = completed * 120 + episodes * 10 + rated * 25;
    const level = Math.floor(xp / 500) + 1;
    return { total: library.length, watching, completed, plan, episodes, rated, xp, level };
  }, [library]);

  const milestones = useMemo(
    () => [
      { name: 'Lost & Found', desc: 'Save your first anime', unlocked: stats.total >= 1 },
      { name: 'Episode Rookie', desc: 'Watch 10+ episodes', unlocked: stats.episodes >= 10 },
      { name: 'Series Finished', desc: 'Complete 1+ series', unlocked: stats.completed >= 1 },
      { name: 'The Archivist', desc: 'Save 10+ anime', unlocked: stats.total >= 10 },
      { name: 'First Review', desc: 'Rate your first anime', unlocked: stats.rated >= 1 },
      { name: 'Completionist', desc: 'Finish 25+ series', unlocked: stats.completed >= 25 },
    ],
    [stats],
  );

  const watchingNow = library.filter((i) => i.status === 'watching').slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Hero Carousel */}
      {airingQuery.isLoading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : currentSlide ? (
        <div className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="grid items-center gap-6 p-6 md:grid-cols-[1fr_200px] md:p-8">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Badge tone="brand">
                  <Sparkles className="h-3 w-3" />
                  Currently Airing
                </Badge>
                {currentSlide.score && <Badge tone="warning">★ {currentSlide.score.toFixed(1)}</Badge>}
              </div>
              <h1 className="text-2xl font-extrabold sm:text-3xl">
                {getAnimeTitle(currentSlide, titleLang)}
              </h1>
              <p className="line-clamp-2 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                {currentSlide.synopsis || 'Explore episodes, trailers, and airing times.'}
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Link to={`/anime/${currentSlide.mal_id}`}>
                  <Button size="sm" leftIcon={<Play className="h-3.5 w-3.5" />}>
                    View Details
                  </Button>
                </Link>
                {!libraryMap.has(currentSlide.mal_id) && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      upsertAnime.mutate(
                        {
                          mal_id: currentSlide.mal_id,
                          title: getAnimeTitle(currentSlide, titleLang),
                          image: getAnimePoster(currentSlide, dataSaver),
                          status: settings?.default_status || 'plan',
                          total_episodes: currentSlide.episodes || 0,
                          is_airing: Boolean(currentSlide.airing),
                        },
                        { onSuccess: () => showToast('Added to library', 'success') },
                      );
                    }}
                  >
                    + Add to List
                  </Button>
                )}
              </div>
            </div>
            <Link to={`/anime/${currentSlide.mal_id}`} className="hidden aspect-[3/4] overflow-hidden rounded-xl md:block">
              <img
                src={getAnimePoster(currentSlide, dataSaver)}
                alt={getAnimeTitle(currentSlide, titleLang)}
                className="h-full w-full object-cover"
              />
            </Link>
          </div>

          {slides.length > 1 && (
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-black/20 px-6 py-2.5">
              <div className="flex gap-1.5">
                {slides.map((s, idx) => (
                  <button
                    key={s.mal_id}
                    type="button"
                    aria-label={`Slide ${idx + 1}`}
                    onClick={() => setSlideIdx(idx)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === slideIdx ? 'w-6 bg-[var(--brand-accent)]' : 'w-1.5 bg-white/20'
                    }`}
                  />
                ))}
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => setSlideIdx((i) => (i - 1 + slides.length) % slides.length)}
                  className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => setSlideIdx((i) => (i + 1) % slides.length)}
                  className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Watching</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--status-watching)]">{stats.watching}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Completed</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--status-completed)]">{stats.completed}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Episodes Watched</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{stats.episodes}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Level {stats.level}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--brand-accent)]">{stats.xp} XP</p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left 2 cols: Continue Watching + My Journey */}
        <div className="space-y-6 lg:col-span-2">
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Continue Watching</h2>
              <Link to="/watchlist" className="text-xs text-[var(--brand-accent)] hover:underline">
                Full Watchlist →
              </Link>
            </div>
            {watchingNow.length === 0 ? (
              <EmptyState
                title="Nothing watching right now"
                description="Add an anime from Discover or Seasonal to track episodes here."
                action={
                  <Link to="/discover">
                    <Button size="sm">Browse Anime</Button>
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {watchingNow.map((item) => (
                  <div
                    key={item.mal_id}
                    className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-2.5"
                  >
                    <Link to={`/anime/${item.mal_id}`} className="h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-white/5">
                      {item.image && <img src={item.image} alt="" className="h-full w-full object-cover" />}
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link to={`/anime/${item.mal_id}`} className="block truncate text-xs font-semibold hover:text-[var(--brand-accent)]">
                        {item.title}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                        Ep {item.next_episode} {item.total_episodes ? `/ ${item.total_episodes}` : ''}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        upsertAnime.mutate({
                          mal_id: item.mal_id,
                          title: item.title || `Anime #${item.mal_id}`,
                          image: item.image || undefined,
                          status:
                            item.total_episodes > 0 && item.next_episode + 1 >= item.total_episodes
                              ? 'completed'
                              : 'watching',
                          next_episode: item.next_episode + 1,
                          total_episodes: item.total_episodes,
                        })
                      }
                    >
                      +1
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-400" />
                <h2 className="text-base font-bold">My Journey</h2>
              </div>
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                {milestones.filter((m) => m.unlocked).length} / {milestones.length} unlocked
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {milestones.map((m) => (
                <div
                  key={m.name}
                  className={`rounded-xl border p-3 ${
                    m.unlocked
                      ? 'border-[var(--border-active)] bg-violet-500/10'
                      : 'border-[var(--border-subtle)] bg-white/[0.02] opacity-55'
                  }`}
                >
                  <p className="text-xs font-semibold">{m.name}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{m.desc}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Right col: Tracker Feed + Upcoming */}
        <div className="space-y-6">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">My Tracker Feed</h2>
              <Badge tone="watching">Realtime</Badge>
            </div>
            {notifications.length === 0 ? (
              <p className="py-4 text-xs text-[var(--text-muted)]">
                Follow airing anime to see episode drops and sequel alerts here.
              </p>
            ) : (
              <div className="space-y-2">
                {notifications.slice(0, 5).map((n) => (
                  <Link
                    key={n.id}
                    to={n.mal_id ? `/anime/${n.mal_id}` : '/dashboard'}
                    className="block rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] p-2.5 text-xs hover:border-[var(--border-active)]"
                  >
                    <p className="font-medium">{n.message}</p>
                    <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                      {new Date(n.created_at).toLocaleDateString()}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-orange-400" />
              <h2 className="text-base font-bold">Top Upcoming</h2>
            </div>
            {upcomingQuery.isLoading ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              <div className="space-y-2">
                {(upcomingQuery.data?.data ?? []).slice(0, 5).map((u) => (
                  <Link
                    key={u.mal_id}
                    to={`/anime/${u.mal_id}`}
                    className="flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-white/[0.04]"
                  >
                    <img
                      src={getAnimePoster(u, true)}
                      alt=""
                      className="h-11 w-8 rounded-md object-cover bg-white/5"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{getAnimeTitle(u, titleLang)}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{u.type || 'TV'}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
