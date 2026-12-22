'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type PendingPhase = 'idle' | 'pending' | 'slow' | 'error';

export const SLOW_THRESHOLD_MS = 8000;
export const DEFAULT_TIMEOUT_MS = 15000;

interface PendingOptions {
  slowAfterMs?: number;
  timeoutMs?: number;
  timeoutMessage?: string;
}

export function usePendingStatus(options: PendingOptions = {}) {
  const slowAfterMs = options.slowAfterMs ?? SLOW_THRESHOLD_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeoutMessage =
    options.timeoutMessage ?? 'This is taking too long. Please try again.';

  const [phase, setPhase] = useState<PendingPhase>('idle');
  const [error, setError] = useState<string | null>(null);

  const slowTimerRef = useRef<number | null>(null);
  const timeoutTimerRef = useRef<number | null>(null);
  const runIdRef = useRef(0);

  const clearTimers = useCallback(() => {
    if (slowTimerRef.current !== null) {
      window.clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
    if (timeoutTimerRef.current !== null) {
      window.clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    runIdRef.current++;
    clearTimers();
    setPhase('idle');
    setError(null);
  }, [clearTimers]);

  const fail = useCallback(
    (message: string, runId?: number) => {
      if (runId !== undefined && runId !== runIdRef.current) return;
      runIdRef.current++;
      clearTimers();
      setError(message);
      setPhase('error');
    },
    [clearTimers],
  );

  const start = useCallback(
    (onTimeout?: () => void) => {
      clearTimers();
      const runId = ++runIdRef.current;
      setError(null);
      setPhase('pending');

      if (slowAfterMs > 0 && slowAfterMs < timeoutMs) {
        slowTimerRef.current = window.setTimeout(() => {
          if (runId !== runIdRef.current) return;
          setPhase('slow');
        }, slowAfterMs);
      }

      if (timeoutMs > 0) {
        timeoutTimerRef.current = window.setTimeout(() => {
          if (runId !== runIdRef.current) return;
          clearTimers();
          setError(timeoutMessage);
          setPhase('error');
          onTimeout?.();
        }, timeoutMs);
      }

      return runId;
    },
    [clearTimers, slowAfterMs, timeoutMs, timeoutMessage],
  );

  useEffect(() => clearTimers, [clearTimers]);

  return {
    phase,
    error,
    isPending: phase === 'pending' || phase === 'slow',
    isSlow: phase === 'slow',
    isError: phase === 'error',
    start,
    reset,
    fail,
  };
}
