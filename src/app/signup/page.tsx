'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock, Mail, MailCheck, User } from 'lucide-react';
import { AnimyxLogo } from '@/components/brand/AnimyxLogo';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

const POSTER_SHOWCASE = [
  { title: 'Frieren', tone: 'from-accent-from/40 via-elevated to-accent-to/30' },
  { title: 'Dandadan', tone: 'from-status-watching/35 via-elevated to-accent-from/30' },
  { title: 'Solo Leveling', tone: 'from-accent-to/35 via-elevated to-surface' },
  { title: 'Apothecary', tone: 'from-status-completed/30 via-elevated to-accent-from/25' },
];

function getPasswordStrength(pw: string): { label: string; colorClass: string; pct: number } {
  if (!pw) return { label: 'At least 8 characters', colorClass: 'text-muted', pct: 0 };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { label: 'Weak', colorClass: 'text-status-dropped', pct: 33 };
  if (score <= 3) return { label: 'Fair', colorClass: 'text-status-plan', pct: 66 };
  return { label: 'Strong', colorClass: 'text-status-completed', pct: 100 };
}

export default function SignUpPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    username?: string;
    email?: string;
    password?: string;
  }>({});
  const [confirmEmailSent, setConfirmEmailSent] = useState<string | null>(null);

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const nextErrors: typeof fieldErrors = {};

    const cleanUser = username.trim();
    const cleanEmail = email.trim();

    if (cleanUser.length < 3) {
      nextErrors.username = 'Username must be at least 3 characters.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});

    if (!isSupabaseConfigured()) {
      setFormError('Supabase environment variables are not configured.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { username: cleanUser },
        },
      });
      if (signUpError) throw signUpError;

      if (data.session) {
        showToast('Account created!', 'success');
        router.push('/');
        router.refresh();
      } else {
        setConfirmEmailSent(cleanEmail);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Sign up failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-bg lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="hidden flex-col justify-between border-r border-border bg-surface p-12 lg:flex">
        <Link href="/" aria-label="Animyx home" className="inline-flex items-center">
          <AnimyxLogo size={72} withWordmark priority />
        </Link>

        <div className="space-y-6">
          <div className="space-y-3">
            <h2 className="font-heading text-4xl font-bold leading-tight text-text">
              Build your anime library in seconds.
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-muted">
              Track every episode, curate custom lists, and keep your seasonal watchlist organized in one place.
            </p>
          </div>

          <div className="grid max-w-md grid-cols-4 gap-3" aria-hidden="true">
            {POSTER_SHOWCASE.map((item) => (
              <div
                key={item.title}
                className={cn(
                  'relative flex aspect-[2/3] items-end rounded-[18px] border border-border bg-gradient-to-br p-2.5 shadow-lg',
                  item.tone,
                )}
              >
                <span className="line-clamp-1 text-[11px] font-semibold text-text/90">
                  {item.title}
                </span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-muted">Free &amp; open for anime fans.</p>
      </div>

      {/* Right Form Panel */}
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-border bg-surface p-8">
          {confirmEmailSent ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-accent">
                <MailCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="font-heading text-2xl font-bold text-text">Check your email</h1>
              <p className="text-sm leading-relaxed text-muted">
                We sent a confirmation link to{' '}
                <span className="font-medium text-text">{confirmEmailSent}</span>. Open it to activate your account.
              </p>
              <Link
                href="/login"
                className="accent-gradient inline-flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-95"
              >
                Log in
              </Link>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Link href="/" aria-label="Animyx home" className="inline-flex items-center lg:hidden">
                  <AnimyxLogo size={40} withWordmark priority />
                </Link>
                <h1 className="font-heading text-2xl font-bold text-text">Create account</h1>
                <p className="text-sm text-muted">
                  Already have an account?{' '}
                  <Link href="/login" className="font-medium text-accent hover:text-accent-pink">
                    Log in
                  </Link>
                </p>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-status-dropped/35 bg-status-dropped/10 px-4 py-3 text-xs text-status-dropped"
                >
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="username" className="block text-xs font-medium text-muted">
                    Username
                  </label>
                  <div className="relative">
                    <User
                      className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="username"
                      type="text"
                      required
                      minLength={3}
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (fieldErrors.username) setFieldErrors((p) => ({ ...p, username: undefined }));
                      }}
                      placeholder="otaku_kun"
                      aria-invalid={Boolean(fieldErrors.username)}
                      className="h-11 w-full rounded-xl border border-border bg-bg pr-4 pl-10 text-sm text-text placeholder:text-muted/70"
                    />
                  </div>
                  {fieldErrors.username && (
                    <p className="text-xs text-status-dropped">{fieldErrors.username}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="email" className="block text-xs font-medium text-muted">
                    Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                      }}
                      placeholder="you@example.com"
                      aria-invalid={Boolean(fieldErrors.email)}
                      className="h-11 w-full rounded-xl border border-border bg-bg pr-4 pl-10 text-sm text-text placeholder:text-muted/70"
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="text-xs text-status-dropped">{fieldErrors.email}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="password" className="block text-xs font-medium text-muted">
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                      }}
                      placeholder="••••••••"
                      aria-invalid={Boolean(fieldErrors.password)}
                      className="h-11 w-full rounded-xl border border-border bg-bg pr-12 pl-10 text-sm text-text placeholder:text-muted/70"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute top-0 right-0 flex h-11 w-11 items-center justify-center rounded-r-xl text-muted hover:text-text cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className={cn('text-[11px] font-medium', strength.colorClass)}>
                      {strength.label}
                    </span>
                    {password.length > 0 && (
                      <div className="h-1 w-24 overflow-hidden rounded-full bg-elevated">
                        <div
                          className="accent-gradient h-full transition-all"
                          style={{ width: `${strength.pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                  {fieldErrors.password && (
                    <p className="text-xs text-status-dropped">{fieldErrors.password}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="accent-gradient min-h-11 w-full rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {loading ? 'Creating account...' : 'Create Account'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
