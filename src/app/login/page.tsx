'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Mail } from 'lucide-react';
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
    <div className="grid min-h-screen bg-[#0B0B10] lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="hidden flex-col justify-between border-r border-[#2A2A38] bg-[#14141C] p-12 lg:flex">
        <Link href="/" className="font-heading text-2xl font-bold text-[#F2F2F7]">
          ANIM<span className="text-[#A78BFA]">YX</span>
        </Link>
        <div className="space-y-4">
          <h2 className="font-heading text-4xl font-bold leading-tight text-[#F2F2F7]">
            Track every episode. Never miss a premiere.
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-[#9A9AB0]">
            Your dark cinematic anime hub for seasonal discovery, watchlists, and release alerts.
          </p>
        </div>
        <p className="text-xs text-[#9A9AB0]">Free &amp; open for anime fans.</p>
      </div>

      {/* Right Form Panel */}
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-[#2A2A38] bg-[#14141C] p-8">
          <div className="space-y-1.5">
            <Link href="/" className="font-heading text-lg font-bold text-[#F2F2F7] lg:hidden">
              ANIM<span className="text-[#A78BFA]">YX</span>
            </Link>
            <h1 className="font-heading text-2xl font-bold text-[#F2F2F7]">Sign in</h1>
            <p className="text-sm text-[#9A9AB0]">
              New to Animyx?{' '}
              <Link href="/signup" className="font-medium text-[#A78BFA] hover:text-[#E879F9]">
                Create an account
              </Link>
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#F87171]/35 bg-[#F87171]/10 px-4 py-3 text-xs text-[#F87171]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-xs font-medium text-[#9A9AB0]">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#9A9AB0]" aria-hidden="true" />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-11 w-full rounded-xl border border-[#2A2A38] bg-[#0B0B10] pr-4 pl-10 text-sm text-[#F2F2F7] placeholder:text-[#9A9AB0]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-xs font-medium text-[#9A9AB0]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#9A9AB0]" aria-hidden="true" />
                <input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-11 w-full rounded-xl border border-[#2A2A38] bg-[#0B0B10] pr-4 pl-10 text-sm text-[#F2F2F7] placeholder:text-[#9A9AB0]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="accent-gradient min-h-11 w-full rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
