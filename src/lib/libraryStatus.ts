export type LibraryStatus = 'watching' | 'completed' | 'plan_to_watch' | 'dropped';

export type ActiveLibraryStatus = 'watching' | 'completed' | 'plan_to_watch';

export const ACTIVE_LIBRARY_STATUSES: Array<{ value: ActiveLibraryStatus; label: string }> = [
  { value: 'watching', label: 'Watching' },
  { value: 'plan_to_watch', label: 'Plan to Watch' },
  { value: 'completed', label: 'Completed' },
];

export const STATUS_LABELS: Record<LibraryStatus, string> = {
  watching: 'Watching',
  completed: 'Completed',
  plan_to_watch: 'Plan to Watch',
  dropped: 'Dropped',
};

export function normalizeAiringState(
  airingStatus?: string | null,
): 'unreleased' | 'airing' | 'finished' {
  const normalized = (airingStatus ?? '').trim().toUpperCase();
  if (normalized === 'NOT_YET_RELEASED' || normalized === 'NOT YET AIRED') {
    return 'unreleased';
  }
  if (
    normalized === 'RELEASING' ||
    normalized === 'HIATUS' ||
    normalized === 'AIRING'
  ) {
    return 'airing';
  }
  return 'finished';
}

/**
 * Returns the allowed library statuses for an anime based on its current airing status.
 * When `currentStatus` is provided, returns only the OTHER allowed statuses for the dropdown.
 */
export function getAllowedStatuses(
  airingStatus?: string | null,
  currentStatus?: LibraryStatus | null,
): ActiveLibraryStatus[] {
  const state = normalizeAiringState(airingStatus);
  let allowed: ActiveLibraryStatus[];

  if (state === 'unreleased') {
    allowed = ['plan_to_watch'];
  } else if (state === 'airing') {
    allowed = ['plan_to_watch', 'watching'];
  } else {
    allowed = ['plan_to_watch', 'watching', 'completed'];
  }

  if (currentStatus) {
    return allowed.filter((s) => s !== currentStatus);
  }
  return allowed;
}

export function isStatusAllowed(
  airingStatus: string | null | undefined,
  status: LibraryStatus,
): boolean {
  return (getAllowedStatuses(airingStatus) as LibraryStatus[]).includes(status);
}

export function getStatusLabel(status: LibraryStatus): string {
  return STATUS_LABELS[status] ?? 'Add to List';
}
