export type TopLoaderPhase = 'idle' | 'loading' | 'slow' | 'error';

export interface TopLoaderSnapshot {
  phase: TopLoaderPhase;
  message: string | null;
  retryable: boolean;
}

export interface TopLoaderStartOptions {
  /** Optional identifier so stale calls do not finish a newer navigation. */
  id?: string;
  /** Delay before showing "Still loading…". Defaults to 8000ms. */
  slowAfterMs?: number;
  /** Hard timeout after which loading stops with an error state. Defaults to 15000ms. */
  timeoutMs?: number;
  /** Optional manual retry handler (never called automatically). */
  onRetry?: () => void;
  /** Message shown on timeout or generic failure. */
  timeoutMessage?: string;
}

type Listener = (snapshot: TopLoaderSnapshot) => void;

const SLOW_DEFAULT_MS = 8000;
const TIMEOUT_DEFAULT_MS = 15000;

let activeToken = 0;
let activeId: string | null = null;
let activeRetry: (() => void) | null = null;
let slowTimer: number | null = null;
let timeoutTimer: number | null = null;
let snapshot: TopLoaderSnapshot = {
  phase: 'idle',
  message: null,
  retryable: false,
};

const listeners = new Set<Listener>();

function emit(next: TopLoaderSnapshot) {
  snapshot = next;
  for (const listener of listeners) {
    listener(snapshot);
  }
}

function clearTimers() {
  if (slowTimer !== null) {
    window.clearTimeout(slowTimer);
    slowTimer = null;
  }
  if (timeoutTimer !== null) {
    window.clearTimeout(timeoutTimer);
    timeoutTimer = null;
  }
}

export function subscribeTopLoader(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getTopLoaderSnapshot(): TopLoaderSnapshot {
  return snapshot;
}

export function startTopLoader(options: TopLoaderStartOptions = {}): number {
  if (typeof window === 'undefined') return 0;
  clearTimers();

  const token = ++activeToken;
  activeId = options.id ?? null;
  activeRetry = options.onRetry ?? null;

  const slowAfterMs = options.slowAfterMs ?? SLOW_DEFAULT_MS;
  const timeoutMs = options.timeoutMs ?? TIMEOUT_DEFAULT_MS;
  const timeoutMessage =
    options.timeoutMessage ?? 'Taking too long to load. Please try again.';

  emit({ phase: 'loading', message: null, retryable: false });

  if (slowAfterMs > 0 && slowAfterMs < timeoutMs) {
    slowTimer = window.setTimeout(() => {
      if (token !== activeToken) return;
      emit({ phase: 'slow', message: 'Still loading…', retryable: false });
    }, slowAfterMs);
  }

  if (timeoutMs > 0) {
    timeoutTimer = window.setTimeout(() => {
      if (token !== activeToken) return;
      clearTimers();
      emit({
        phase: 'error',
        message: timeoutMessage,
        retryable: Boolean(activeRetry),
      });
    }, timeoutMs);
  }

  return token;
}

export function doneTopLoader(idOrToken?: string | number) {
  if (typeof window === 'undefined') return;
  if (typeof idOrToken === 'number' && idOrToken !== activeToken) return;
  if (typeof idOrToken === 'string' && activeId !== null && activeId !== idOrToken) return;

  clearTimers();
  activeToken++;
  activeId = null;
  activeRetry = null;
  if (snapshot.phase !== 'idle') {
    emit({ phase: 'idle', message: null, retryable: false });
  }
}

export function failTopLoader(
  message = 'Something went wrong. Please try again.',
  onRetry?: () => void,
  idOrToken?: string | number,
) {
  if (typeof window === 'undefined') return;
  if (typeof idOrToken === 'number' && idOrToken !== activeToken) return;
  if (typeof idOrToken === 'string' && activeId !== null && activeId !== idOrToken) return;

  clearTimers();
  if (onRetry !== undefined) activeRetry = onRetry;
  emit({
    phase: 'error',
    message,
    retryable: Boolean(activeRetry),
  });
}

export function retryTopLoader() {
  const fn = activeRetry;
  if (!fn) {
    dismissTopLoader();
    return;
  }
  fn();
}

export function dismissTopLoader() {
  if (typeof window === 'undefined') return;
  clearTimers();
  activeToken++;
  activeId = null;
  activeRetry = null;
  emit({ phase: 'idle', message: null, retryable: false });
}

/**
 * Briefly flashes the top loader for instant client-only tab switches
 * so navigation feedback feels consistent across views.
 */
export function pulseTopLoader(id?: string) {
  if (typeof window === 'undefined') return;
  const token = startTopLoader({ id, slowAfterMs: 0, timeoutMs: 2000 });
  window.setTimeout(() => {
    doneTopLoader(token);
  }, 180);
}
