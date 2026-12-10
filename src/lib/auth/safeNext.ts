const AUTH_PATHS = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
];

function isValidRelativePath(value: string): boolean {
  if (!value.startsWith('/')) return false;
  if (value.startsWith('//') || value.startsWith('/\\')) return false;
  if (/[\u0000-\u001f\u007f]/.test(value)) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) return false;

  const pathOnly = value.split(/[?#]/)[0] || '/';
  for (const authPath of AUTH_PATHS) {
    if (pathOnly === authPath || pathOnly.startsWith(`${authPath}/`)) {
      return false;
    }
  }
  return true;
}

/**
 * Validates and sanitizes a `next` redirect path to prevent open redirects
 * and auth redirect loops. Returns `/` for any unsafe or invalid target.
 */
export function safeNext(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed || !isValidRelativePath(trimmed)) return '/';

  let decoded: string;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return '/';
  }

  if (!isValidRelativePath(decoded)) return '/';
  return trimmed;
}
