import { Bookmark, Check, Mic, Play } from 'lucide-react';
import type { LibraryStatus } from '@/components/ui/StatusBadge';
import { cn } from '@/lib/utils';

export type CardBadgeStatus = LibraryStatus | 'waiting_for_dub';

export const CARD_STATUS_BADGE_CLASS =
  'inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/25 bg-gradient-to-b from-slate-900/65 to-[#090811]/80 px-2.5 text-[11px] font-semibold tracking-tight text-white shadow-[0_6px_18px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-lg';

export const CARD_STATUS_BADGE_CONFIG: Record<
  CardBadgeStatus,
  { label: string; icon: typeof Check; iconClass: string }
> = {
  completed: {
    label: 'Completed',
    icon: Check,
    iconClass: 'text-emerald-400',
  },
  watching: {
    label: 'Watching',
    icon: Play,
    iconClass: 'text-violet-400',
  },
  plan_to_watch: {
    label: 'Plan to Watch',
    icon: Bookmark,
    iconClass: 'text-amber-400',
  },
  waiting_for_dub: {
    label: 'Waiting for dub',
    icon: Mic,
    iconClass: 'text-purple-300',
  },
};

export function CardStatusBadge({
  status,
  iconOnly = false,
  className,
}: {
  status: CardBadgeStatus;
  iconOnly?: boolean;
  className?: string;
}) {
  const cfg = CARD_STATUS_BADGE_CONFIG[status];
  const Icon = cfg.icon;

  return (
    <span
      role={iconOnly ? 'img' : undefined}
      aria-label={iconOnly ? cfg.label : undefined}
      title={iconOnly ? cfg.label : undefined}
      className={cn(
        CARD_STATUS_BADGE_CLASS,
        iconOnly && 'w-6 justify-center px-0',
        className,
      )}
    >
      <Icon className={cn('h-3 w-3 shrink-0', cfg.iconClass)} aria-hidden="true" />
      {!iconOnly && <span>{cfg.label}</span>}
    </span>
  );
}

export function SubDubBadges({
  hasSub,
  hasDub,
  compact = false,
  blur = true,
  className,
}: {
  hasSub: boolean;
  hasDub: boolean;
  compact?: boolean;
  blur?: boolean;
  className?: string;
}) {
  if (!hasSub && !hasDub) return null;

  return (
    <div className={cn('flex items-center gap-1', className)}>
      {hasSub && (
        <span
          className={cn(
            'rounded bg-[#0a0a0f]/82 font-bold tracking-wider text-[#e9d5ff] ring-1 ring-white/15',
            blur && 'backdrop-blur-xs',
            compact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]',
          )}
        >
          SUB
        </span>
      )}
      {hasDub && (
        <span
          className={cn(
            'rounded bg-[#7c3aed]/88 font-bold tracking-wider text-white ring-1 ring-[#c4b5fd]/35',
            blur && 'backdrop-blur-xs',
            compact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]',
          )}
        >
          DUB
        </span>
      )}
    </div>
  );
}

export function hasAnimeReleasedEpisode({
  rawStatus,
  status,
  nextEpisode,
  nowSec,
}: {
  rawStatus?: string | null;
  status?: string | null;
  nextEpisode?: { episode: number; airingAt: number } | null;
  nowSec?: number | null;
}): boolean {
  if (rawStatus === 'NOT_YET_RELEASED' || status === 'Not yet aired') return false;
  if (rawStatus === 'FINISHED' || status === 'Finished') return true;
  if (rawStatus === 'RELEASING' || status === 'Airing') {
    if (nextEpisode) {
      if (nextEpisode.episode > 1) return true;
      if (nowSec !== null && nowSec !== undefined && nextEpisode.airingAt <= nowSec) return true;
      return false;
    }
    return true;
  }
  return true;
}
