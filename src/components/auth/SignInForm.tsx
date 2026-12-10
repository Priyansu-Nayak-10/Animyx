'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { safeNext } from '@/lib/auth/safeNext';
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
  const [loading, setLoading] = useState(false);
  const [emailErr, setEmailErr] = useState('');
  const [passwordErr, setPasswordErr] = useState('');
  const [note, setNote] = useState(() =>
    initialErrorCode === 'link_expired'
      ? 'Your confirmation or reset link has expired or was already used.'
      : '',
  );

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const safeTarget = safeNext(nextPath);
  const nextQuery = safeTarget !== '/' ? `?next=${encodeURIComponent(safeTarget)}` : '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEmailErr('');
    setPasswordErr('');
    setNote('');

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

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) {
        setNote(mapSignInError(error));
        return;
      }

      router.replace(safeTarget);
      router.refresh();
    } catch {
      setNote('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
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

        <AuthSubmitButton label="Sign in" loadingLabel="Signing in..." loading={loading} />

        <p
          role={note ? 'alert' : undefined}
          aria-live="polite"
          className="mt-3.5 min-h-[1em] text-center text-[0.78rem] text-[#fb7185]"
        >
          {note}
        </p>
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
