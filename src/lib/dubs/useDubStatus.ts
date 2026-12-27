'use client';

import { useEffect, useState } from 'react';
import type { DubStatus } from '@/lib/dubs/mydublist';

const clientDubCache = new Map<number, DubStatus>();
const pendingIds = new Set<number>();
const retryCounts = new Map<number, number>();
const listeners = new Map<number, Set<(status: DubStatus) => void>>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
const MAX_CLIENT_RETRIES = 2;

function scheduleRetry(ids: number[]) {
  const retryable: number[] = [];
  for (const id of ids) {
    if (!listeners.has(id)) continue;
    const count = retryCounts.get(id) ?? 0;
    if (count >= MAX_CLIENT_RETRIES) continue;
    retryCounts.set(id, count + 1);
    retryable.push(id);
  }
  if (retryable.length === 0) return;

  const delayMs = 1000 * Math.max(...retryable.map((id) => retryCounts.get(id) ?? 1));
  setTimeout(() => {
    for (const id of retryable) {
      if (listeners.has(id) && !clientDubCache.has(id)) {
        pendingIds.add(id);
      }
    }
    if (pendingIds.size > 0 && !flushTimer) {
      flushTimer = setTimeout(() => {
        void flushBatch();
      }, 30);
    }
  }, delayMs);
}

function notify(id: number, status: DubStatus) {
  const subs = listeners.get(id);
  if (!subs) return;
  for (const cb of subs) {
    cb(status);
  }
}

async function flushBatch() {
  flushTimer = null;
  const batch = Array.from(pendingIds);
  pendingIds.clear();
  if (batch.length === 0) return;

  for (let i = 0; i < batch.length; i += 100) {
    const chunk = batch.slice(i, i + 100);
    try {
      const res = await fetch(`/api/dubs?ids=${chunk.join(',')}`);
      if (!res.ok) {
        scheduleRetry(chunk);
        continue;
      }
      const data = (await res.json()) as { statuses?: Record<string, DubStatus> };
      const statuses = data.statuses ?? {};
      for (const id of chunk) {
        retryCounts.delete(id);
        const status = statuses[String(id)] ?? 'none';
        clientDubCache.set(id, status);
        notify(id, status);
      }
    } catch {
      // Leave uncached so a later render or scheduled retry can recover
      scheduleRetry(chunk);
    }
  }
}

export function useDubStatus(
  malId: number | null | undefined,
  initialStatus?: DubStatus,
): DubStatus {
  const validId = malId && Number.isInteger(malId) && malId > 0 ? malId : null;
  const [status, setStatus] = useState<DubStatus>(() =>
    initialStatus !== undefined
      ? initialStatus
      : validId
        ? clientDubCache.get(validId) ?? 'none'
        : 'none',
  );

  useEffect(() => {
    if (!validId) return;
    if (initialStatus !== undefined) {
      clientDubCache.set(validId, initialStatus);
      return;
    }

    const cached = clientDubCache.get(validId);
    if (cached) {
      const id = window.setTimeout(() => setStatus(cached), 0);
      return () => window.clearTimeout(id);
    }

    let subs = listeners.get(validId);
    if (!subs) {
      subs = new Set();
      listeners.set(validId, subs);
    }
    subs.add(setStatus);
    pendingIds.add(validId);

    if (!flushTimer) {
      flushTimer = setTimeout(() => {
        void flushBatch();
      }, 30);
    }

    return () => {
      subs?.delete(setStatus);
      if (subs && subs.size === 0) {
        listeners.delete(validId);
      }
    };
  }, [validId, initialStatus]);

  return initialStatus !== undefined
    ? initialStatus
    : validId
      ? clientDubCache.get(validId) ?? status
      : 'none';
}

export function useAnyDubStatus(malIds: Array<number | null | undefined>): DubStatus {
  const validIds = Array.from(
    new Set(malIds.filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0)),
  );
  const key = validIds.join(',');
  const [, setTick] = useState(0);

  useEffect(() => {
    if (validIds.length === 0) return;
    const unsubs: Array<() => void> = [];
    let needsFlush = false;

    for (const id of validIds) {
      if (clientDubCache.has(id)) continue;
      let subs = listeners.get(id);
      if (!subs) {
        subs = new Set();
        listeners.set(id, subs);
      }
      const cb = () => setTick((t) => t + 1);
      subs.add(cb);
      pendingIds.add(id);
      needsFlush = true;
      unsubs.push(() => {
        subs?.delete(cb);
        if (subs && subs.size === 0) listeners.delete(id);
      });
    }

    if (needsFlush && !flushTimer) {
      flushTimer = setTimeout(() => {
        void flushBatch();
      }, 30);
    }

    return () => {
      for (const fn of unsubs) fn();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  let hasPartial = false;
  for (const id of validIds) {
    const st = clientDubCache.get(id);
    if (st === 'full') return 'full';
    if (st === 'partial') hasPartial = true;
  }
  return hasPartial ? 'partial' : 'none';
}
