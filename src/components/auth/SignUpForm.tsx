'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MailCheck } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { safeNext } from '@/lib/auth/safeNext';
import { doneTopLoader, failTopLoader, startTopLoader } from '@/lib/topLoader';
import { usePendingStatus } from '@/hooks/usePendingStatus';
import { useAuthEmail } from './AuthEmailContext';
import { AuthModeToggle } from './AuthModeToggle';
import { EmailField } from './EmailField';
import { PasswordField } from './PasswordField';
import { AuthSubmitButton } from './AuthSubmitButton';

interface SignUpFormProps {
  nextPath: string;
}

export function SignUpForm({ nextPath }: SignUpFormProps) {
  const router = useRouter();
  const { email, setEmail } = useAuthEmail();
  const [password, setPassword] = useState('');
  const pending = usePendingStatus({
    slowAfterMs: 8000,
    timeoutMs: 15000,
    timeoutMessage:
      'Account creation is taking too long. Check your email before trying again.',
  });
  const [emailErr, setEmailErr] = useState('');
  const [passwordErr, setPasswordErr] = useState('');
  const [note, setNote] = useState('');
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const [confirmedEmail, setConfirmedEmail] = useState<string | null>(null);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  const loading = pending.isPending;
  const safeTarget = safeNext(nextPath);
  const nextQuery = safeTarget !== '/' ? `?next=${encodeURIComponent(safeTarget)}` : '';

  const performSignUp = async () => {
    if (submittingRef.current) return;
    setEmailErr('');
    setPasswordErr('');
    setNote('');
    setAlreadyRegistered(false);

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
    } else if (password.length < 8) {
      setPasswordErr('Use at least 8 characters.');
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
      id: 'signup',
      slowAfterMs: 8000,
      timeoutMs: 15000,
      timeoutMessage:
        'Account creation is taking too long. Check your email before trying again.',
    });

    const runId = pending.start(() => {
      timedOut = true;
      submittingRef.current = false;
      const msg =
        'Request timed out. Check your email before trying again.';
      setNote(msg);
      failTopLoader(msg, undefined, loaderToken);
    });

    try {
      const supabase = createClient();
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeTarget)}`;
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: callbackUrl,
        },
      });

      if (timedOut) return;

      if (error) {
        const msg = (error.message || '').toLowerCase();
        const code = (error.code || '').toLowerCase();
        setPassword('');

        if (
          code === 'user_already_exists' ||
          msg.includes('already registered') ||
          msg.includes('already exists')
        ) {
          setAlreadyRegistered(true);
          setNote('That email already has an account.');
          pending.fail('That email already has an account.', runId);
          failTopLoader('That email already has an account.', undefined, loaderToken);
          return;
        }
        if (code === 'weak_password' || msg.includes('password')) {
          setPasswordErr(error.message);
          pending.fail(error.message, runId);
          doneTopLoader(loaderToken);
          passwordRef.current?.focus();
          return;
        }
        if (error.status === 429 || msg.includes('rate limit') || msg.includes('too many requests')) {
          const rateMsg = 'Too many attempts. Wait a minute and try again.';
          setNote(rateMsg);
          pending.fail(rateMsg, runId);
          failTopLoader(rateMsg, undefined, loaderToken);
          return;
        }
        const errMsg = 'Something went wrong. Please try again.';
        setNote(errMsg);
        pending.fail(errMsg, runId);
        failTopLoader(errMsg, undefined, loaderToken);
        return;
      }

      if (data.session) {
        // Keep button disabled and spinner running until the next page appears (or safety timeout fires)
        navigating = true;
        router.replace(safeTarget);
        router.refresh();
        return;
      }

      // Confirmation ON or obfuscated empty-identities response -> show neutral check-email state
      pending.reset();
      doneTopLoader(loaderToken);
      setConfirmedEmail(cleanEmail);
    } catch {
      if (timedOut) return;
      setPassword('');
      const errMsg = 'Something went wrong. Please try again.';
      setNote(errMsg);
      pending.fail(errMsg, runId);
      failTopLoader(errMsg, undefined, loaderToken);
    } finally {
      if (!navigating) {
        submittingRef.current = false;
        doneTopLoader(loaderToken);
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performSignUp();
  };

  if (confirmedEmail) {
    return (
      <div className="rounded-[20px] border border-[rgba(196,181,253,0.12)] bg-[#13131c] p-7 text-center">
        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-[rgba(124,58,237,0.18)] text-[#c4b5fd]">
          <MailCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-ax-display m-0 bg-[linear-gradient(90deg,#ffffff,#c4b5fd_55%,#e879f9)] bg-clip-text text-[2.4rem] leading-none tracking-[0.04em] text-transparent">
          Check your email
        </h1>
        <p className="mt-3 text-[0.92rem] leading-relaxed text-[#a9a4cc]">
          Check your email to confirm your account. We sent a confirmation link to{' '}
          <span className="font-semibold text-[#f5f3ff]">{confirmedEmail}</span>.
        </p>
        <Link
          href={`/login${nextQuery}`}
          className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-xl bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-sm font-semibold text-white transition-opacity hover:opacity-95"
        >
          Back to Sign in
        </Link>
      </div>
    );
  }

  return (
    <div>
      <AuthModeToggle active="signup" nextPath={safeTarget} />

      <p className="mt-[30px] mb-1.5 text-[0.72rem] tracking-[0.2em] text-[#7a76a0] uppercase">
        CREATE ACCOUNT
      </p>
      <h1 className="font-ax-display m-0 bg-[linear-gradient(90deg,#ffffff,#c4b5fd_55%,#e879f9)] bg-clip-text text-[2.8rem] leading-none tracking-[0.04em] text-transparent min-[960px]:text-[3.4rem]">
        Join Animyx
      </h1>
      <p className="mt-2.5 text-[0.95rem] leading-[1.5] text-[#a9a4cc]">
        Free forever. Build your library and follow every release.
      </p>

      <form onSubmit={handleSubmit} noValidate aria-busy={loading} className="mt-[26px]">
        <EmailField
          ref={emailRef}
          value={email}
          disabled={loading}
          onChange={(val) => {
            setEmail(val);
            if (emailErr) setEmailErr('');
            if (alreadyRegistered) setAlreadyRegistered(false);
          }}
          error={emailErr}
        />

        <PasswordField
          ref={passwordRef}
          id="signup-password"
          label="Password"
          value={password}
          disabled={loading}
          onChange={(val) => {
            setPassword(val);
            if (passwordErr) setPasswordErr('');
          }}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          error={passwordErr}
          errorId="signup-password-error"
          showStrength
        />

        <AuthSubmitButton label="Create account" loadingLabel="Creating account…" loading={loading} />

        {pending.isSlow && (
          <p role="status" aria-live="polite" className="mt-3 text-center text-xs text-[#c4b5fd]">
            Still loading…
          </p>
        )}

        <p
          role={note ? 'alert' : undefined}
          aria-live="polite"
          className="mt-3.5 min-h-[1em] text-center text-[0.78rem] text-[#fb7185]"
        >
          {note}{' '}
          {alreadyRegistered && (
            <Link href={`/login${nextQuery}`} className="font-semibold text-[#c4b5fd] underline">
              Sign in
            </Link>
          )}
        </p>
      </form>

      <p className="mt-[18px] text-center text-[0.84rem] leading-[1.7] text-[#7a76a0]">
        By creating an account you agree to the{' '}
        <Link href="/terms" className="font-semibold text-[#c4b5fd] hover:text-white hover:underline">
          Terms
        </Link>{' '}
        and{' '}
        <Link href="/privacy" className="font-semibold text-[#c4b5fd] hover:text-white hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
      <p className="mt-1 text-center text-[0.84rem] leading-[1.7] text-[#7a76a0]">
        Already have an account?{' '}
        <Link
          href={`/login${nextQuery}`}
          className="font-semibold text-[#c4b5fd] hover:text-white hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
