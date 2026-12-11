'use client';

import { useEffect, useState } from 'react';
import type { DubStatus } from '@/lib/dubs/mydublist';

const clientDubCache = new Map<number, DubStatus>();
const pendingIds = new Set<number>();
const listeners = new Map<number, Set<(status: DubStatus) => void>>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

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
      if (!res.ok) continue;
      const data = (await res.json()) as { statuses?: Record<string, DubStatus> };
      const statuses = data.statuses ?? {};
      for (const id of chunk) {
        const status = statuses[String(id)] ?? 'none';
        clientDubCache.set(id, status);
        notify(id, status);
      }
    } catch {
      // Leave uncached so a later render can retry
    }
  }
}

export function useDubStatus(malId: number | null | undefined): DubStatus {
  const validId = malId && Number.isInteger(malId) && malId > 0 ? malId : null;
  const [status, setStatus] = useState<DubStatus>(() =>
    validId ? clientDubCache.get(validId) ?? 'none' : 'none',
  );

  useEffect(() => {
    if (!validId) return;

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
  }, [validId]);

  return validId ? clientDubCache.get(validId) ?? status : 'none';
}
