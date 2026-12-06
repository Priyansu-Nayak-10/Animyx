import { Link } from 'react-router-dom';
import { Plus, Star } from 'lucide-react';
import { cn } from '../../lib/cn';
import { getAnimePoster, getAnimeTitle } from '../../lib/api';
import type { AnimeStatus, FollowedAnimeRow, JikanAnime } from '../../types/anime';
import { Badge } from '../ui';

interface AnimeCardProps {
  anime: JikanAnime;
  followed?: FollowedAnimeRow;
  titleLang?: 'english' | 'romaji' | 'japanese';
  dataSaver?: boolean;
  onQuickAdd?: (anime: JikanAnime) => void;
}

const statusTone: Record<AnimeStatus, 'watching' | 'plan' | 'completed' | 'dropped'> = {
  watching: 'watching',
  plan: 'plan',
  completed: 'completed',
  dropped: 'dropped',
};

export function AnimeCard({ anime, followed, titleLang = 'english', dataSaver = false, onQuickAdd }: AnimeCardProps) {
  const title = getAnimeTitle(anime, titleLang);
  const poster = getAnimePoster(anime, dataSaver);

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all duration-200 hover:border-[var(--border-active)] hover:-translate-y-0.5">
      <Link to={`/anime/${anime.mal_id}`} className="relative aspect-[3/4] w-full overflow-hidden bg-[var(--bg-elevated)]">
        {poster ? (
          <img
            src={poster}
            alt={title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">No image</div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />

        {anime.score ? (
          <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-amber-300 backdrop-blur-md tabular-nums">
            <Star className="h-3 w-3 fill-amber-300" />
            {anime.score.toFixed(1)}
          </div>
        ) : null}

        {followed && (
          <div className="absolute top-2.5 right-2.5">
            <Badge tone={statusTone[followed.status]} className="backdrop-blur-md capitalize">
              {followed.status}
            </Badge>
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col justify-between gap-2 p-3">
        <Link
          to={`/anime/${anime.mal_id}`}
          className="line-clamp-2 text-xs font-semibold leading-snug text-[var(--text-primary)] group-hover:text-[var(--brand-accent)]"
        >
          {title}
        </Link>

        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] tabular-nums">
          <span>
            {anime.type || 'TV'} • {anime.episodes ? `${anime.episodes} ep` : '? ep'}
          </span>
          {onQuickAdd && !followed && (
            <button
              type="button"
              onClick={() => onQuickAdd(anime)}
              aria-label={`Add ${title} to watchlist`}
              className={cn(
                'inline-flex h-6 w-6 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-active)] hover:text-white cursor-pointer',
              )}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
