'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { AlertCircle, Loader2, RotateCw, X } from 'lucide-react';
import {
  dismissTopLoader,
  doneTopLoader,
  getTopLoaderSnapshot,
  retryTopLoader,
  startTopLoader,
  subscribeTopLoader,
  type TopLoaderSnapshot,
} from '@/lib/topLoader';

export function TopProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loaderState, setLoaderState] = useState<TopLoaderSnapshot>(() =>
    getTopLoaderSnapshot(),
  );

  const trickleTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const visibleRef = useRef(false);
  const firstMountRef = useRef(true);

  const clearVisualTimers = () => {
    if (trickleTimerRef.current !== null) {
      window.clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const beginBar = () => {
    clearVisualTimers();
    visibleRef.current = true;
    setVisible(true);
    setProgress(22);

    trickleTimerRef.current = window.setInterval(() => {
      setProgress((prev) => (prev < 88 ? prev + (90 - prev) * 0.18 : prev));
    }, 220);
  };

  const finishBar = () => {
    clearVisualTimers();
    if (!visibleRef.current) return;
    setProgress(100);
    hideTimerRef.current = window.setTimeout(() => {
      visibleRef.current = false;
      setVisible(false);
      setProgress(0);
    }, 180);
  };

  const stopBarImmediately = () => {
    clearVisualTimers();
    visibleRef.current = false;
    setVisible(false);
    setProgress(0);
  };

  // Subscribe to shared loader controller
  useEffect(() => {
    const sync = (next: TopLoaderSnapshot) => {
      setLoaderState(next);
      if (next.phase === 'loading') {
        beginBar();
      } else if (next.phase === 'idle') {
        finishBar();
      } else if (next.phase === 'error') {
        stopBarImmediately();
      }
    };

    const unsubscribe = subscribeTopLoader(sync);
    return () => {
      unsubscribe();
      clearVisualTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Finish whenever the route (pathname or search params) actually changes
  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return;
    }
    doneTopLoader();
  }, [pathname, searchParams]);

  // Trigger on internal link clicks and stop cleanly on back/forward
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const target = e.target as Element | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      let nextUrl: URL;
      try {
        nextUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (nextUrl.origin !== window.location.origin) return;
      if (
        nextUrl.pathname === window.location.pathname &&
        nextUrl.search === window.location.search
      ) {
        doneTopLoader();
        return;
      }

      startTopLoader({
        id: 'link-nav',
        slowAfterMs: 8000,
        timeoutMs: 15000,
        timeoutMessage: 'This page is taking too long to load.',
        onRetry: () => {
          window.location.assign(nextUrl.href);
        },
      });
    };

    const onPopState = () => {
      dismissTopLoader();
      stopBarImmediately();
    };

    document.addEventListener('click', onClick, { capture: true });
    window.addEventListener('popstate', onPopState);
    return () => {
      document.removeEventListener('click', onClick, { capture: true });
      window.removeEventListener('popstate', onPopState);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showSlowPill = loaderState.phase === 'slow';
  const showErrorPill = loaderState.phase === 'error';

  if (!visible && !showSlowPill && !showErrorPill) return null;

  return (
    <>
      {visible && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2.5px] bg-transparent"
        >
          <div
            className="h-full bg-[linear-gradient(90deg,#7c3aed,#c026d3,#e879f9)] shadow-[0_0_10px_rgba(192,38,211,0.7)] transition-[width] duration-200 ease-out motion-reduce:transition-none"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {showSlowPill && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#3a2a63] bg-[#14131c]/95 px-3.5 py-1.5 text-xs font-medium text-[#e9d5ff] shadow-xl backdrop-blur-md"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c084fc]" aria-hidden="true" />
          <span>{loaderState.message || 'Still loading…'}</span>
        </div>
      )}

      {showErrorPill && (
        <div
          role="alert"
          className="fixed top-3 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2.5 rounded-full border border-status-dropped/40 bg-[#1a1114]/95 py-1.5 pr-2 pl-3.5 text-xs font-medium text-[#fecaca] shadow-xl backdrop-blur-md"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-status-dropped" aria-hidden="true" />
          <span className="truncate">{loaderState.message || 'Something went wrong.'}</span>
          {loaderState.retryable && (
            <button
              type="button"
              onClick={retryTopLoader}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[linear-gradient(135deg,#7c3aed,#c026d3)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-95 cursor-pointer"
            >
              <RotateCw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={dismissTopLoader}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#fca5a5]/80 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
