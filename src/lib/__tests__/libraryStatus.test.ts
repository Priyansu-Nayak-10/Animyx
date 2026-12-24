import { describe, expect, it } from 'vitest';
import {
  ACTIVE_LIBRARY_STATUSES,
  getAllowedStatuses,
  getStatusLabel,
  isStatusAllowed,
} from '../libraryStatus';

describe('libraryStatus rules', () => {
  it('supports only watching, plan_to_watch, and completed (no dropped)', () => {
    expect(ACTIVE_LIBRARY_STATUSES.map((s) => s.value)).toEqual([
      'watching',
      'plan_to_watch',
      'completed',
    ]);
    expect(isStatusAllowed('FINISHED', 'dropped' as never)).toBe(false);
    expect(getStatusLabel('watching')).toBe('Watching');
    expect(getStatusLabel('plan_to_watch')).toBe('Plan to Watch');
    expect(getStatusLabel('completed')).toBe('Completed');
  });

  it('restricts unreleased anime to Plan to Watch only', () => {
    expect(getAllowedStatuses('NOT_YET_RELEASED')).toEqual(['plan_to_watch']);
    expect(getAllowedStatuses('Not yet aired')).toEqual(['plan_to_watch']);
    expect(isStatusAllowed('NOT_YET_RELEASED', 'plan_to_watch')).toBe(true);
    expect(isStatusAllowed('NOT_YET_RELEASED', 'watching')).toBe(false);
    expect(isStatusAllowed('NOT_YET_RELEASED', 'completed')).toBe(false);
  });

  it('restricts airing and hiatus anime to Plan to Watch and Watching only', () => {
    expect(getAllowedStatuses('RELEASING')).toEqual(['plan_to_watch', 'watching']);
    expect(getAllowedStatuses('HIATUS')).toEqual(['plan_to_watch', 'watching']);
    expect(getAllowedStatuses('Airing')).toEqual(['plan_to_watch', 'watching']);
    expect(isStatusAllowed('RELEASING', 'completed')).toBe(false);
  });

  it('allows all three statuses for finished anime and keeps current status when not excluded', () => {
    expect(getAllowedStatuses('FINISHED')).toEqual([
      'plan_to_watch',
      'watching',
      'completed',
    ]);
    expect(getAllowedStatuses(null)).toEqual([
      'plan_to_watch',
      'watching',
      'completed',
    ]);
  });
});
