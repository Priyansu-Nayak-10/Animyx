import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BellRing, CalendarDays, LineChart, Sparkles } from 'lucide-react';
import { Badge, Button, Card } from '../components/ui';
import { useAuth } from '../features/auth/AuthContext';
import { animeApi, getAnimePoster, getAnimeTitle } from '../lib/api';

export function LandingPage() {
  const { session } = useAuth();
  const { data } = useQuery({
    queryKey: ['landing-airing'],
    queryFn: () => animeApi.getAiring(8),
  });

  const airing = data?.data ?? [];

  return (
    <div className="auth-mesh-bg min-h-screen text-[var(--text-primary)]">
      {/* Top Navbar */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 md:px-6">
        <Link to="/" className="font-display text-2xl font-extrabold tracking-tight">
          ANIM<span className="text-[var(--brand-accent)]">YX</span>
        </Link>
        <div className="flex items-center gap-2.5">
          {session ? (
            <Link to="/dashboard">
              <Button size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                Open Dashboard
              </Button>
            </Link>
          ) : (
            <>
              <Link to="/signin">
                <Button variant="ghost" size="sm">
                  Sign In
                </Button>
              </Link>
              <Link to="/signup">
                <Button size="sm">Get Started</Button>
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pt-10 pb-14 text-center md:px-6 md:pt-16">
        <Badge tone="brand" className="mb-4">
          <Sparkles className="h-3 w-3" />
          Animyx v2 • Track, Schedule &amp; Discover
        </Badge>
        <h1 className="mx-auto max-w-3xl text-4xl font-extrabold tracking-tight sm:text-5xl md:text-6xl">
          Your personal anime command center.
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
          Track every episode, explore live airing schedules, unlock personal analytics, and get instant Telegram or
          push alerts the moment new episodes drop.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link to={session ? '/dashboard' : '/signup'}>
            <Button size="lg">{session ? 'Go to Dashboard' : 'Create Free Account'}</Button>
          </Link>
          <Link to="/signin">
            <Button variant="secondary" size="lg">
              Sign In
            </Button>
          </Link>
        </div>
      </section>

      {/* Feature Bento */}
      <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-12 md:grid-cols-3 md:px-6">
        <Card className="space-y-2">
          <CalendarDays className="h-5 w-5 text-[var(--brand-accent)]" />
          <h2 className="text-base font-semibold">Live Airing Calendar</h2>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Exact episode countdowns powered by AniList airing schedules—filterable to only the shows you follow.
          </p>
        </Card>
        <Card className="space-y-2">
          <BellRing className="h-5 w-5 text-emerald-400" />
          <h2 className="text-base font-semibold">Telegram &amp; Push Alerts</h2>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Episode drops, premieres, sequels, and finale prompts delivered to Telegram, Web Push, and in-app Realtime.
          </p>
        </Card>
        <Card className="space-y-2">
          <LineChart className="h-5 w-5 text-blue-400" />
          <h2 className="text-base font-semibold">Deep Insights &amp; MAL/AL Import</h2>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Watch time, genre breakdowns, studio spotlights, XP milestones, and instant MyAnimeList / AniList imports.
          </p>
        </Card>
      </section>

      {/* Currently Airing Strip */}
      {airing.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-16 md:px-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold">Currently Airing</h2>
            <Link to={session ? '/seasonal' : '/signup'} className="text-xs text-[var(--brand-accent)] hover:underline">
              Explore all →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-8">
            {airing.slice(0, 8).map((anime) => (
              <Link
                key={anime.mal_id}
                to={session ? `/anime/${anime.mal_id}` : '/signup'}
                className="group overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              >
                <div className="aspect-[3/4] overflow-hidden">
                  <img
                    src={getAnimePoster(anime, true)}
                    alt={getAnimeTitle(anime)}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <p className="truncate p-2 text-[11px] font-medium text-[var(--text-secondary)] group-hover:text-white">
                  {getAnimeTitle(anime)}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
