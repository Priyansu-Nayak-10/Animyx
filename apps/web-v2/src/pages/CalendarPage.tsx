import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Clock } from 'lucide-react';
import { Badge, Card, EmptyState, Skeleton, Switch } from '../components/ui';
import { useLibrary } from '../hooks/useLibrary';
import { animeApi } from '../lib/api';
import type { AniListCalendarEntry } from '../types/anime';

export function CalendarPage() {
  const [followedOnly, setFollowedOnly] = useState(false);
  const { items: library } = useLibrary();

  const { data, isLoading } = useQuery({
    queryKey: ['anime-calendar'],
    queryFn: () => animeApi.getCalendar(),
  });

  const followedIds = useMemo(() => new Set(library.map((i) => i.mal_id)), [library]);

  const grouped = useMemo(() => {
    const entries = (data?.data ?? []).filter((e) => {
      if (!e.media?.idMal) return false;
      if (followedOnly && !followedIds.has(e.media.idMal)) return false;
      return true;
    });

    const buckets = new Map<string, AniListCalendarEntry[]>();
    for (const entry of entries) {
      const date = new Date(entry.airingAt * 1000);
      const dayKey = date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
      const list = buckets.get(dayKey) ?? [];
      list.push(entry);
      buckets.set(dayKey, list);
    }
    return Array.from(buckets.entries());
  }, [data, followedOnly, followedIds]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Airing Calendar</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Live 7-day episode schedule in your local timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).
          </p>
        </div>
        <Switch checked={followedOnly} onCheckedChange={setFollowedOnly} label="My followed only" />
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : grouped.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-8 w-8" />}
          title="No scheduled episodes"
          description={
            followedOnly
              ? 'None of your followed anime have episodes airing in the next 7 days.'
              : 'Could not load airing schedule right now.'
          }
        />
      ) : (
        <div className="space-y-6">
          {grouped.map(([day, items]) => (
            <section key={day} className="space-y-3">
              <h2 className="text-sm font-semibold text-[var(--brand-accent)]">{day}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => {
                  const malId = item.media.idMal!;
                  const airDate = new Date(item.airingAt * 1000);
                  const timeStr = airDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  const title = item.media.title?.english || item.media.title?.romaji || `Anime #${malId}`;
                  const isFollowed = followedIds.has(malId);

                  return (
                    <Link key={`${malId}-${item.episode}`} to={`/anime/${malId}`}>
                      <Card className="flex items-center gap-3 p-3 transition-colors hover:border-[var(--border-active)]">
                        <img
                          src={item.media.coverImage?.medium || item.media.coverImage?.large || ''}
                          alt=""
                          className="h-16 w-12 shrink-0 rounded-lg object-cover bg-white/5"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="truncate text-xs font-semibold text-white">{title}</p>
                          <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {timeStr}
                            </span>
                            <span>• Ep {item.episode}</span>
                          </div>
                          {isFollowed && <Badge tone="watching">Following</Badge>}
                        </div>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
