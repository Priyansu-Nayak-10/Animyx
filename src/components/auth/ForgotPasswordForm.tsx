'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { safeNext } from '@/lib/auth/safeNext';
import { useAuthEmail } from './AuthEmailContext';
import { EmailField } from './EmailField';
import { AuthSubmitButton } from './AuthSubmitButton';

interface ForgotPasswordFormProps {
  nextPath: string;
}

export function ForgotPasswordForm({ nextPath }: ForgotPasswordFormProps) {
  const { email, setEmail } = useAuthEmail();
  const [loading, setLoading] = useState(false);
  const [emailErr, setEmailErr] = useState('');
  const [errorNote, setErrorNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const safeTarget = safeNext(nextPath);
  const nextQuery = safeTarget !== '/' ? `?next=${encodeURIComponent(safeTarget)}` : '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEmailErr('');
    setErrorNote('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setEmailErr('Email is required.');
      emailRef.current?.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEmailErr('Enter a valid email address.');
      emailRef.current?.focus();
      return;
    }

    if (!isSupabaseConfigured()) {
      setErrorNote('Authentication is not configured for this environment.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
      });

      if (error) {
        const msg = (error.message || '').toLowerCase();
        if (error.status === 429 || msg.includes('rate limit') || msg.includes('too many requests')) {
          setErrorNote('Too many attempts. Wait a minute and try again.');
          return;
        }
      }

      // Always show neutral success message regardless of whether account exists
      setSubmitted(true);
    } catch {
      setErrorNote('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <p className="mb-1.5 text-[0.72rem] tracking-[0.2em] text-[#7a76a0] uppercase">
        PASSWORD RESET
      </p>
      <h1 className="font-ax-display m-0 bg-[linear-gradient(90deg,#ffffff,#c4b5fd_55%,#e879f9)] bg-clip-text text-[2.8rem] leading-none tracking-[0.04em] text-transparent min-[960px]:text-[3.4rem]">
        Forgot password
      </h1>
      <p className="mt-2.5 text-[0.95rem] leading-[1.5] text-[#a9a4cc]">
        Enter your email and we&apos;ll send a link to reset your password.
      </p>

      {submitted ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-6 rounded-[18px] border border-[rgba(196,181,253,0.18)] bg-[#13131c] p-6"
        >
          <p className="text-[0.95rem] leading-relaxed text-[#f5f3ff]">
            If an account exists for that email, a reset link is on its way.
          </p>
          <Link
            href={`/login${nextQuery}`}
            className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-sm font-semibold text-white transition-opacity hover:opacity-95"
          >
            Back to Sign in
          </Link>
        </div>
      ) : (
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

          <AuthSubmitButton label="Send reset link" loadingLabel="Sending link..." loading={loading} />

          <p
            role={errorNote ? 'alert' : undefined}
            aria-live="polite"
            className="mt-3.5 min-h-[1em] text-center text-[0.78rem] text-[#fb7185]"
          >
            {errorNote}
          </p>
        </form>
      )}

      <p className="mt-[18px] text-center text-[0.84rem] leading-[1.7] text-[#7a76a0]">
        Remembered your password?{' '}
        <Link
          href={`/login${nextQuery}`}
          className="font-semibold text-[#c4b5fd] hover:text-white hover:underline"
        >
          Back to Sign in
        </Link>
      </p>
    </div>
  );
}
