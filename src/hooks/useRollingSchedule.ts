'use client';

import { useEffect, useRef, useState } from 'react';
import { getMsUntilLocalMidnight, getYmdInTz } from '@/components/calendar/scheduleUtils';

interface UseRollingScheduleOptions {
  initialServerNowSec: number;
  userTz: string;
  airingTimestamps: number[];
  onMidnightRollover: () => void;
  simulatedNowMs?: number;
}

/**
 * Single-timer hook for the rolling schedule:
 * - Re-evaluates every 30s AND at the exact next airing timestamp.
 * - Schedules local midnight rollover in `userTz` without page reload.
 * - Pauses timers when document is hidden and immediately recomputes on visibilitychange.
 * - Supports `simulatedNowMs` injection for testing.
 */
export function useRollingSchedule({
  initialServerNowSec,
  userTz,
  airingTimestamps,
  onMidnightRollover,
  simulatedNowMs,
}: UseRollingScheduleOptions) {
  const [nowMs, setNowMs] = useState<number>(() =>
    simulatedNowMs ?? initialServerNowSec * 1000,
  );
  const lastYmdRef = useRef<string>(
    getYmdInTz(new Date(simulatedNowMs ?? initialServerNowSec * 1000), userTz),
  );
  const onRolloverRef = useRef(onMidnightRollover);

  useEffect(() => {
    onRolloverRef.current = onMidnightRollover;
  }, [onMidnightRollover]);

  useEffect(() => {
    if (simulatedNowMs !== undefined) {
      const id = window.setTimeout(() => {
        setNowMs(simulatedNowMs);
        const nextYmd = getYmdInTz(new Date(simulatedNowMs), userTz);
        if (nextYmd !== lastYmdRef.current) {
          lastYmdRef.current = nextYmd;
          onRolloverRef.current();
        }
      }, 0);
      return () => window.clearTimeout(id);
    }

    let timerId: number | null = null;

    const clearTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const tickAndSchedule = () => {
      clearTimer();
      if (document.hidden) return;

      const currentMs = Date.now();
      setNowMs(currentMs);

      const currentYmd = getYmdInTz(new Date(currentMs), userTz);
      if (currentYmd !== lastYmdRef.current) {
        lastYmdRef.current = currentYmd;
        onRolloverRef.current();
      }

      const currentSec = Math.floor(currentMs / 1000);
      let nextAirAtSec: number | null = null;
      for (const ts of airingTimestamps) {
        if (ts > currentSec && (nextAirAtSec === null || ts < nextAirAtSec)) {
          nextAirAtSec = ts;
        }
      }

      const msTo30s = 30_000;
      const msToNextAir =
        nextAirAtSec !== null
          ? nextAirAtSec * 1000 - currentMs + 50
          : Number.POSITIVE_INFINITY;
      const msToMidnight = getMsUntilLocalMidnight(currentMs, userTz) + 150;

      const delay = Math.max(250, Math.min(msTo30s, msToNextAir, msToMidnight));
      timerId = window.setTimeout(tickAndSchedule, delay);
    };

    const initId = window.setTimeout(tickAndSchedule, 0);

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearTimer();
      } else {
        tickAndSchedule();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearTimeout(initId);
      clearTimer();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [userTz, airingTimestamps, simulatedNowMs]);

  return {
    nowMs,
    nowSec: Math.floor(nowMs / 1000),
  };
}
