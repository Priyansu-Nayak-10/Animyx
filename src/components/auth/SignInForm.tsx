'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { safeNext } from '@/lib/auth/safeNext';
import { doneTopLoader, failTopLoader, startTopLoader } from '@/lib/topLoader';
import { usePendingStatus } from '@/hooks/usePendingStatus';
import { useAuthEmail } from './AuthEmailContext';
import { AuthModeToggle } from './AuthModeToggle';
import { EmailField } from './EmailField';
import { PasswordField } from './PasswordField';
import { AuthSubmitButton } from './AuthSubmitButton';

interface SignInFormProps {
  nextPath: string;
  initialErrorCode?: string;
}

function mapSignInError(err: { message?: string; status?: number; code?: string }): string {
  const msg = (err.message || '').toLowerCase();
  const code = (err.code || '').toLowerCase();
  if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
    return 'Incorrect email or password.';
  }
  if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
    return 'Confirm your email first. Check your inbox for the link.';
  }
  if (err.status === 429 || msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Too many attempts. Wait a minute and try again.';
  }
  return 'Something went wrong. Please try again.';
}

export function SignInForm({ nextPath, initialErrorCode }: SignInFormProps) {
  const router = useRouter();
  const { email, setEmail } = useAuthEmail();
  const [password, setPassword] = useState('');
  const pending = usePendingStatus({
    slowAfterMs: 8000,
    timeoutMs: 20000,
    timeoutMessage: 'Sign in timed out. Please try again.',
  });
  const [emailErr, setEmailErr] = useState('');
  const [passwordErr, setPasswordErr] = useState('');
  const [note, setNote] = useState(() =>
    initialErrorCode === 'link_expired'
      ? 'Your confirmation or reset link has expired or was already used.'
      : '',
  );
  const [canRetry, setCanRetry] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);
  const redirectingRef = useRef(false);
  const mountedRef = useRef(true);
  const loaderTokenRef = useRef<number | null>(null);

  const loading = pending.isPending || redirecting;
  const safeTarget = safeNext(nextPath);
  const nextQuery = safeTarget !== '/' ? `?next=${encodeURIComponent(safeTarget)}` : '';

  const clearPendingAndLoader = useCallback(() => {
    pending.reset();
    if (loaderTokenRef.current !== null) {
      doneTopLoader(loaderTokenRef.current);
      loaderTokenRef.current = null;
    }
  }, [pending]);

  const completeSignInRedirect = useCallback(() => {
    if (!mountedRef.current || redirectingRef.current) return;
    redirectingRef.current = true;
    submittingRef.current = false;
    clearPendingAndLoader();
    setNote('');
    setCanRetry(false);
    setRedirecting(true);
    router.replace(safeTarget);
    router.refresh();
  }, [clearPendingAndLoader, router, safeTarget]);

  useEffect(() => {
    mountedRef.current = true;
    let unsubscribe: (() => void) | null = null;

    if (isSupabaseConfigured()) {
      const supabase = createClient();
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        if (!mountedRef.current) return;
        if (session && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED')) {
          completeSignInRedirect();
        }
      });
      unsubscribe = () => subscription.unsubscribe();
    }

    return () => {
      mountedRef.current = false;
      unsubscribe?.();
      clearPendingAndLoader();
    };
  }, [clearPendingAndLoader, completeSignInRedirect]);

  const performSignIn = async () => {
    if (submittingRef.current) return;
    setEmailErr('');
    setPasswordErr('');
    setNote('');
    setCanRetry(false);

    const cleanEmail = email.trim().toLowerCase();
    let firstInvalid: HTMLInputElement | null = null;

    if (!cleanEmail) {
      setEmailErr('Email is required.');
      firstInvalid = emailRef.current;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEmailErr('Enter a valid email address.');
      firstInvalid = emailRef.current;
    }

    if (!password) {
      setPasswordErr('Password is required.');
      if (!firstInvalid) firstInvalid = passwordRef.current;
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    if (!isSupabaseConfigured()) {
      setNote('Authentication is not configured for this environment.');
      return;
    }

    submittingRef.current = true;
    let timedOut = false;
    let navigating = false;

    const loaderToken = startTopLoader({
      id: 'signin',
      slowAfterMs: 8000,
      timeoutMs: 20000,
      timeoutMessage: 'Sign in timed out. Please try again.',
    });
    loaderTokenRef.current = loaderToken;

    const runId = pending.start(() => {
      void (async () => {
        if (!mountedRef.current || redirectingRef.current) return;
        try {
          const supabase = createClient();
          const { data } = await supabase.auth.getSession();
          if (!mountedRef.current || redirectingRef.current) return;
          if (data?.session) {
            completeSignInRedirect();
            return;
          }
        } catch {
          // Fall through to timeout UI if session check fails
        }
        if (!mountedRef.current || redirectingRef.current) return;
        timedOut = true;
        submittingRef.current = false;
        setCanRetry(true);
        setNote('Sign in timed out. Please try again.');
        failTopLoader('Sign in timed out. Please try again.', undefined, loaderToken);
      })();
    });

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (!mountedRef.current) return;

      if (!error) {
        navigating = true;
        completeSignInRedirect();
        return;
      }

      if (timedOut) return;

      const msg = mapSignInError(error);
      setNote(msg);
      setCanRetry(false);
      pending.fail(msg, runId);
      failTopLoader(msg, undefined, loaderToken);
      return;
    } catch {
      if (!mountedRef.current || timedOut) return;
      const msg = 'Something went wrong. Please try again.';
      setNote(msg);
      setCanRetry(true);
      pending.fail(msg, runId);
      failTopLoader(msg, undefined, loaderToken);
    } finally {
      if (!navigating) {
        submittingRef.current = false;
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performSignIn();
  };

  return (
    <div>
      <AuthModeToggle active="login" nextPath={safeTarget} />

      <p className="mt-[30px] mb-1.5 text-[0.72rem] tracking-[0.2em] text-[#7a76a0] uppercase">
        SIGN IN
      </p>
      <h1 className="font-ax-display m-0 bg-[linear-gradient(90deg,#ffffff,#c4b5fd_55%,#e879f9)] bg-clip-text text-[2.8rem] leading-none tracking-[0.04em] text-transparent min-[960px]:text-[3.4rem]">
        Welcome back
      </h1>
      <p className="mt-2.5 text-[0.95rem] leading-[1.5] text-[#a9a4cc]">
        Pick up where you left off with your library and release alerts.
      </p>

      <form onSubmit={handleSubmit} noValidate aria-busy={loading} className="mt-[26px]">
        <EmailField
          ref={emailRef}
          value={email}
          disabled={loading}
          onChange={(val) => {
            setEmail(val);
            if (emailErr) setEmailErr('');
          }}
          error={emailErr}
        />

        <PasswordField
          ref={passwordRef}
          id="signin-password"
          label="Password"
          value={password}
          disabled={loading}
          onChange={(val) => {
            setPassword(val);
            if (passwordErr) setPasswordErr('');
          }}
          autoComplete="current-password"
          placeholder="Your password"
          error={passwordErr}
          errorId="signin-password-error"
          labelRight={
            <Link
              href={`/forgot-password${nextQuery}`}
              className="text-[0.8rem] font-semibold text-[#c4b5fd] hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
            >
              Forgot password?
            </Link>
          }
        />

        <AuthSubmitButton label="Sign in" loadingLabel="Signing in…" loading={loading} />

        {pending.isSlow && (
          <p role="status" aria-live="polite" className="mt-3 text-center text-xs text-[#c4b5fd]">
            Still loading…
          </p>
        )}

        <div
          role={note ? 'alert' : undefined}
          aria-live="polite"
          className="mt-3.5 min-h-[1em] text-center text-[0.78rem] text-[#fb7185]"
        >
          <span>{note}</span>
          {canRetry && note && (
            <button
              type="button"
              onClick={() => void performSignIn()}
              className="ml-2 font-semibold text-[#c4b5fd] underline hover:text-white cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      </form>

      <p className="mt-[18px] text-center text-[0.84rem] leading-[1.7] text-[#7a76a0]">
        New to Animyx?{' '}
        <Link
          href={`/signup${nextQuery}`}
          className="font-semibold text-[#c4b5fd] hover:text-white hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
