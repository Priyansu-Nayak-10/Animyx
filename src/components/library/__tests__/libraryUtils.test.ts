import { describe, expect, it } from 'vitest';
import {
  getLibraryPageSize,
  isValidSortKey,
  LIBRARY_COMPLETED_PAGE_SIZE,
  LIBRARY_PAGE_SIZE,
  matchesLibraryType,
  paginateLibraryItems,
} from '../libraryUtils';

describe('libraryUtils type filter, sort validation, and pagination', () => {
  it('matchesLibraryType distinguishes MOVIE from all other formats including unknown', () => {
    expect(matchesLibraryType('MOVIE', 'all')).toBe(true);
    expect(matchesLibraryType('MOVIE', 'movies')).toBe(true);
    expect(matchesLibraryType('movie', 'movies')).toBe(true);
    expect(matchesLibraryType('MOVIE', 'series')).toBe(false);

    expect(matchesLibraryType('TV', 'series')).toBe(true);
    expect(matchesLibraryType('ONA', 'series')).toBe(true);
    expect(matchesLibraryType('OVA', 'series')).toBe(true);
    expect(matchesLibraryType(null, 'series')).toBe(true);
    expect(matchesLibraryType(undefined, 'series')).toBe(true);
    expect(matchesLibraryType(null, 'movies')).toBe(false);
  });

  it('validates saved sort keys and rejects unknown values', () => {
    expect(isValidSortKey('updated')).toBe(true);
    expect(isValidSortKey('title')).toBe(true);
    expect(isValidSortKey('rating')).toBe(true);
    expect(isValidSortKey('invalid')).toBe(false);
    expect(isValidSortKey(null)).toBe(false);
  });

  it('paginates at 28 items per page and clamps to last page when items shrink', () => {
    expect(LIBRARY_PAGE_SIZE).toBe(28);
    const items = Array.from({ length: 60 }, (_, i) => i + 1);

    const p1 = paginateLibraryItems(items, 1);
    expect(p1.page).toBe(1);
    expect(p1.totalPages).toBe(3);
    expect(p1.items).toHaveLength(28);
    expect(p1.items[0]).toBe(1);
    expect(p1.items[27]).toBe(28);

    const p3 = paginateLibraryItems(items, 3);
    expect(p3.page).toBe(3);
    expect(p3.items).toEqual([57, 58, 59, 60]);

    // When items are removed and page 3 no longer exists, clamp to last page (2)
    const shrunk = items.slice(0, 40);
    const clamped = paginateLibraryItems(shrunk, 3);
    expect(clamped.page).toBe(2);
    expect(clamped.totalPages).toBe(2);
    expect(clamped.items).toHaveLength(12);
    expect(clamped.items[0]).toBe(29);
  });

  it('uses 30 items per page for Completed tab and 28 for other tabs', () => {
    expect(LIBRARY_COMPLETED_PAGE_SIZE).toBe(30);
    expect(getLibraryPageSize('completed')).toBe(30);
    expect(getLibraryPageSize('watching')).toBe(28);
    expect(getLibraryPageSize('plan_to_watch')).toBe(28);
    expect(getLibraryPageSize('following')).toBe(28);
    expect(getLibraryPageSize('dub_watch')).toBe(28);

    const stackedCompleted = Array.from({ length: 35 }, (_, i) => i + 1);
    const p1 = paginateLibraryItems(stackedCompleted, 1, getLibraryPageSize('completed'));
    expect(p1.totalPages).toBe(2);
    expect(p1.items).toHaveLength(30);
    const p2 = paginateLibraryItems(stackedCompleted, 2, getLibraryPageSize('completed'));
    expect(p2.items).toEqual([31, 32, 33, 34, 35]);
  });
});
