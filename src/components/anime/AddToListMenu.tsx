'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Edit3, Loader2, Plus, Trash2 } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useToast } from '@/components/ui/Toast';
import type { AnimeSnapshot } from '@/lib/actions/snapshot';
import {
  ACTIVE_LIBRARY_STATUSES,
  getStatusLabel,
  isStatusAllowed,
  isUnreleasedAiringStatus,
  type LibraryStatus,
} from '@/lib/libraryStatus';
import {
  CARD_STATUS_BADGE_CLASS,
  CARD_STATUS_BADGE_CONFIG,
} from '@/components/ui/CardStatusBadge';
import { Dropdown } from '@/components/ui/Dropdown';
import { cn } from '@/lib/utils';

export type AddToListVariant =
  | 'primary'
  | 'secondary'
  | 'card'
  | 'icon'
  | 'compact'
  | 'library'
  | 'badge';

interface AddToListMenuProps {
  anilistId: number;
  airingStatus?: string | null;
  snapshot?: Partial<AnimeSnapshot>;
  variant?: AddToListVariant;
  onEdit?: () => void;
  onOpenChange?: (open: boolean) => void;
  triggerClassName?: string;
  badgeIconOnly?: boolean;
  useStatusIcon?: boolean;
  shortPlannedLabel?: boolean;
}

export function AddToListMenu({
  anilistId,
  airingStatus,
  snapshot,
  variant = 'primary',
  onEdit,
  onOpenChange,
  triggerClassName,
  badgeIconOnly = false,
  useStatusIcon = false,
  shortPlannedLabel = false,
}: AddToListMenuProps) {
  const { entries, saveLibraryStatus, removeLibraryEntry } = useLibrary();
  const { showToast } = useToast();
  const [pending, setPending] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const pendingRef = useRef(false);
  const timeoutRef = useRef<number | null>(null);
  const current = entries.get(anilistId);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!confirmRemoveOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmRemoveOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmRemoveOpen]);

  const effectiveAiringStatus = airingStatus ?? current?.airing_status ?? null;
  const isUnreleased = isUnreleasedAiringStatus(effectiveAiringStatus);
  const options = isUnreleased
    ? []
    : ACTIVE_LIBRARY_STATUSES.map((s) => ({
        value: s.value,
        label: s.label,
        disabled: !isStatusAllowed(effectiveAiringStatus, s.value),
      }));
  const currentLabel = current ? getStatusLabel(current.status) : null;
  const title = snapshot?.title ?? current?.title ?? `Anime #${anilistId}`;

  if (isUnreleased && !current) {
    return null;
  }

  const runAction = async (fn: () => Promise<void>) => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    let timedOut = false;
    timeoutRef.current = window.setTimeout(() => {
      timedOut = true;
      pendingRef.current = false;
      setPending(false);
      showToast('Request timed out. Please try again.', 'error');
    }, 15000);
    try {
      await fn();
    } finally {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      if (!timedOut) {
        pendingRef.current = false;
        setPending(false);
      }
    }
  };

  const footerActions: Array<{
    label: string;
    icon?: React.ReactNode;
    danger?: boolean;
    onClick: () => void;
  }> = [];

  if (current && onEdit) {
    footerActions.push({
      label: 'Edit details',
      icon: <Edit3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
      onClick: onEdit,
    });
  }

  if (current) {
    footerActions.push({
      label: 'Remove from library',
      icon: <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
      danger: true,
      onClick: () => setConfirmRemoveOpen(true),
    });
  }

  const isBadge = variant === 'badge';
  const isIconUnlinked = (variant === 'icon' || isBadge) && !current;
  const isIconLinked = (variant === 'icon' || isBadge) && Boolean(current);
  const badgeCfg = current ? CARD_STATUS_BADGE_CONFIG[current.status] : null;

  const defaultTriggerClass =
    variant === 'icon' || isBadge
      ? isIconUnlinked
        ? 'flex h-7 w-7 items-center justify-center rounded-full border border-white/25 bg-[#0a0a0f]/82 text-white backdrop-blur-md transition-colors hover:border-purple-400 hover:bg-purple-600/80'
        : badgeIconOnly
          ? cn(
              CARD_STATUS_BADGE_CLASS,
              'h-7 w-7 justify-center px-0 transition-opacity hover:opacity-90 cursor-pointer',
            )
          : cn(
              CARD_STATUS_BADGE_CLASS,
              'h-7 gap-1 px-2 sm:gap-1.5 sm:px-2.5 transition-opacity hover:opacity-90 cursor-pointer',
            )
      : variant === 'compact'
        ? current
          ? 'inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-1.5 font-mono text-[10px] font-bold text-emerald-300 transition-colors hover:bg-emerald-500/30'
          : 'inline-flex shrink-0 items-center gap-1 rounded-lg border border-purple-400/25 bg-[#08060F] px-2.5 py-1.5 font-mono text-[10px] font-bold text-slate-300 transition-colors hover:border-purple-400/60 hover:text-white'
        : variant === 'card' || variant === 'library'
          ? current
            ? 'inline-flex h-9 w-full items-center justify-between gap-1.5 rounded-lg border border-[#3a2a63] bg-[#1a1826] px-3 text-xs font-semibold text-[#f5f3ff] shadow-md transition-colors hover:border-[#a855f7]'
            : 'inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold accent-gradient text-white shadow-md hover:opacity-95 border-0'
          : variant === 'primary'
            ? 'inline-flex min-h-11 items-center justify-between gap-1.5 rounded-xl px-4 text-sm font-semibold accent-gradient text-white shadow-lg shadow-accent-from/25 hover:opacity-95 border-0'
            : 'inline-flex min-h-11 items-center justify-between gap-1.5 rounded-xl px-4 text-sm font-semibold border border-border bg-elevated text-text hover:border-accent/50';

  return (
    <>
      <Dropdown
        options={options}
        value={current?.status ?? ''}
        disabled={pending}
        align={variant === 'icon' || variant === 'compact' || isBadge ? 'right' : 'left'}
        ariaLabel={currentLabel ? `Library status: ${currentLabel}` : `Add ${title} to library`}
        onChange={(val) => {
          void runAction(() => saveLibraryStatus(anilistId, val as LibraryStatus, snapshot));
        }}
        onOpenChange={onOpenChange}
        searchable={false}
        footerActions={footerActions}
        triggerClassName={cn(defaultTriggerClass, triggerClassName)}
        renderTrigger={({ open }) => {
          if (isIconUnlinked) {
            return pending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            );
          }

          if (isIconLinked && badgeCfg) {
            const StatusIcon = badgeCfg.icon;
            if (badgeIconOnly) {
              return pending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <StatusIcon
                  className={cn('h-3.5 w-3.5 shrink-0', badgeCfg.iconClass)}
                  aria-hidden="true"
                />
              );
            }
            return (
              <>
                <StatusIcon
                  className={cn('h-3 w-3 shrink-0', badgeCfg.iconClass)}
                  aria-hidden="true"
                />
                <span
                  className={cn(
                    isBadge
                      ? 'max-w-[56px] min-[400px]:max-w-[76px] truncate'
                      : 'max-w-[76px] truncate',
                  )}
                >
                  {pending ? '…' : currentLabel}
                </span>
                <ChevronDown
                  className={cn(
                    'h-3 w-3 shrink-0 opacity-80 transition-transform duration-150',
                    open && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
              </>
            );
          }

          if ((variant === 'card' || variant === 'compact') && !current) {
            return (
              <span className="flex items-center gap-1">
                {pending ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                {pending && <span>Saving…</span>}
              </span>
            );
          }

          const triggerStatusLabel =
            shortPlannedLabel && current?.status === 'plan_to_watch' ? 'Planned' : currentLabel;
          const TriggerStatusIcon = useStatusIcon && badgeCfg ? badgeCfg.icon : Check;
          const triggerStatusIconClass =
            useStatusIcon && badgeCfg ? badgeCfg.iconClass : 'text-emerald-400';

          return (
            <>
              <span
                className={cn(
                  'flex items-center gap-1.5',
                  shortPlannedLabel ? 'whitespace-nowrap' : 'truncate',
                )}
              >
                {pending ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                ) : current ? (
                  <TriggerStatusIcon
                    className={cn('h-3.5 w-3.5 shrink-0', triggerStatusIconClass)}
                    aria-hidden="true"
                  />
                ) : (
                  <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className={shortPlannedLabel ? 'whitespace-nowrap' : 'truncate'}>
                  {pending ? 'Saving…' : triggerStatusLabel || 'Add to List'}
                </span>
              </span>
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 shrink-0 opacity-85 transition-transform duration-150',
                  open && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </>
          );
        }}
      />

      {confirmRemoveOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={`remove-title-${anilistId}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-elevated p-5 shadow-2xl">
              <div className="space-y-1.5">
                <h2
                  id={`remove-title-${anilistId}`}
                  className="font-heading text-base font-bold text-text"
                >
                  Remove from library?
                </h2>
                <p className="text-xs text-muted">
                  Are you sure you want to remove <strong className="text-text">{title}</strong>{' '}
                  from your library?
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmRemoveOpen(false)}
                  className="min-h-9 rounded-xl border border-border bg-surface px-3.5 text-xs font-semibold text-muted hover:text-text cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmRemoveOpen(false);
                    void runAction(() => removeLibraryEntry(anilistId));
                  }}
                  className="min-h-9 rounded-xl bg-status-dropped px-3.5 text-xs font-semibold text-bg hover:opacity-90 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
