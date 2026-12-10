'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Mail } from 'lucide-react';
import { AnimyxLogo } from '@/components/brand/AnimyxLogo';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/Toast';

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const nextPath = searchParams.get('next') || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isSupabaseConfigured()) {
      setError('Supabase environment variables are not configured.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) throw authError;

      showToast('Signed in successfully', 'success');
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-bg lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="hidden flex-col justify-between border-r border-border bg-card p-12 lg:flex">
        <Link href="/" aria-label="Animyx home" className="inline-flex items-center">
          <AnimyxLogo size={72} withWordmark priority />
        </Link>
        <div className="space-y-4">
          <h2 className="font-heading text-4xl font-bold leading-tight text-text">
            Track every episode. Never miss a premiere.
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-muted">
            Your dark cinematic anime hub for seasonal discovery, watchlists, and release alerts.
          </p>
        </div>
        <p className="text-xs text-muted">Free &amp; open for anime fans.</p>
      </div>

      {/* Right Form Panel */}
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-border bg-card p-8">
          <div className="space-y-1.5">
            <Link href="/" aria-label="Animyx home" className="inline-flex items-center lg:hidden">
              <AnimyxLogo size={40} withWordmark priority />
            </Link>
            <h1 className="font-heading text-2xl font-bold text-text">Sign in</h1>
            <p className="text-sm text-muted">
              New to Animyx?{' '}
              <Link href="/signup" className="font-medium text-accent hover:text-accent-pink">
                Create an account
              </Link>
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-danger-border bg-danger-border/20 px-4 py-3 text-xs text-danger"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-xs font-medium text-label">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-muted" aria-hidden="true" />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-11 w-full rounded-[11px] border border-input-border bg-input-bg pr-4 pl-10 text-sm text-text placeholder:text-muted/70"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-xs font-medium text-label">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-muted" aria-hidden="true" />
                <input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-11 w-full rounded-[11px] border border-input-border bg-input-bg pr-4 pl-10 text-sm text-text placeholder:text-muted/70"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="accent-gradient min-h-11 w-full rounded-[11px] text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
