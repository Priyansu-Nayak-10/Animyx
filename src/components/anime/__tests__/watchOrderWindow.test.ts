import { describe, expect, it } from 'vitest';
import { getMobileWatchOrderWindow } from '../WatchOrderSection';

describe('getMobileWatchOrderWindow', () => {
  it('returns all items when total <= 4', () => {
    expect(getMobileWatchOrderWindow(4, 2)).toEqual({ start: 0, end: 4 });
    expect(getMobileWatchOrderWindow(3, 0)).toEqual({ start: 0, end: 3 });
  });

  it('places the current anime second from the top with its neighbors', () => {
    expect(getMobileWatchOrderWindow(38, 10)).toEqual({ start: 9, end: 13 });
  });

  it('clamps to start and end boundaries cleanly', () => {
    expect(getMobileWatchOrderWindow(38, 0)).toEqual({ start: 0, end: 4 });
    expect(getMobileWatchOrderWindow(38, 1)).toEqual({ start: 0, end: 4 });
    expect(getMobileWatchOrderWindow(38, 37)).toEqual({ start: 34, end: 38 });
    expect(getMobileWatchOrderWindow(38, 36)).toEqual({ start: 34, end: 38 });
  });
});
