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
