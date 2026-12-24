import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  __resetDubCacheForTests,
  getDubStatus,
  getDubStatusMapStrict,
} from '../mydublist';
import { GET as getDubsRoute } from '@/app/api/dubs/route';

describe('MyDubList shared dub cache and /api/dubs', () => {
  beforeEach(() => {
    __resetDubCacheForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    __resetDubCacheForTests();
  });

  it('does not cache failed fetches as none and recovers on retry/next request', async () => {
    let callCount = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        callCount += 1;
        if (callCount <= 2) {
          throw new DOMException('The operation was aborted', 'AbortError');
        }
        return new Response(
          JSON.stringify({ '20': 6, '11061': 7, partial: [999] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }),
    );

    const req1 = new NextRequest('http://localhost:3000/api/dubs?ids=20,11061,999');
    const res1 = await getDubsRoute(req1);
    expect(res1.status).toBe(503);
    expect(res1.headers.get('cache-control')).toBe('no-store');
    expect(callCount).toBe(2); // retried once

    const req2 = new NextRequest('http://localhost:3000/api/dubs?ids=20,11061,999,12345');
    const res2 = await getDubsRoute(req2);
    expect(res2.status).toBe(200);
    expect(res2.headers.get('cache-control')).toContain('s-maxage=3600');
    const body2 = (await res2.json()) as { statuses: Record<string, string> };
    expect(body2.statuses).toEqual({
      '20': 'full',
      '11061': 'full',
      '999': 'partial',
      '12345': 'none',
    });

    // Shared source for detail page returns identical status without extra fetch.
    expect(await getDubStatus(20)).toBe('full');
    expect(await getDubStatus(11061)).toBe('full');
    expect(callCount).toBe(3);
  });

  it('rejects empty MyDubList payload and returns ok: false', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({}), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );

    const strict = await getDubStatusMapStrict([20, 11061]);
    expect(strict).toEqual({ ok: false, statuses: {} });
  });

  it('keeps last good data if a refresh after TTL fails', async () => {
    let now = new Date('2026-01-01T00:00:00Z').getTime();
    vi.spyOn(Date, 'now').mockImplementation(() => now);

    let shouldFail = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        if (shouldFail) {
          return new Response('Upstream error', { status: 502 });
        }
        return new Response(JSON.stringify({ '20': 6, '11061': 7 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );

    const initial = await getDubStatusMapStrict([20, 11061]);
    expect(initial).toEqual({
      ok: true,
      statuses: { 20: 'full', 11061: 'full' },
    });

    // Advance past 24h TTL and make upstream fail.
    now += 25 * 60 * 60 * 1000;
    shouldFail = true;

    const afterFailedRefresh = await getDubStatusMapStrict([20, 11061]);
    expect(afterFailedRefresh).toEqual({
      ok: true,
      statuses: { 20: 'full', 11061: 'full' },
    });
  });
});
