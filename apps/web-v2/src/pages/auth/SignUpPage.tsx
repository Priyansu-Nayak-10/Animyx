import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Eye, EyeOff, Loader2, Lock, Mail, User, X } from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button, Input, Modal, useToast } from '../../components/ui';
import { useAuth } from '../../features/auth/AuthContext';
import { supabase } from '../../lib/supabase';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;

  const labels = ['Weak', 'Fair', 'Good', 'Strong'];
  const colors = ['bg-red-500', 'bg-amber-500', 'bg-violet-500', 'bg-emerald-500'];
  const idx = Math.max(0, score - 1);
  return { score, label: labels[idx], color: colors[idx] };
}

export function SignUpPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [errors, setErrors] = useState<{ username?: string; email?: string; password?: string }>({});

  useEffect(() => {
    if (session) navigate('/dashboard', { replace: true });
  }, [session, navigate]);

  // Debounced username availability check against Supabase user_profiles
  useEffect(() => {
    const trimmed = username.trim();
    if (trimmed.length < 3) {
      setUsernameStatus('idle');
      return;
    }

    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const { data, error } = await supabase
          .from('user_profiles')
          .select('name')
          .ilike('name', trimmed)
          .maybeSingle();

        if (cancelled) return;
        if (error) {
          setUsernameStatus('available');
          return;
        }
        setUsernameStatus(data ? 'taken' : 'available');
      } catch {
        if (!cancelled) setUsernameStatus('available');
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username]);

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const nextErrors: { username?: string; email?: string; password?: string } = {};

    const cleanName = username.trim();
    if (cleanName.length < 3) {
      nextErrors.username = 'Username must be at least 3 characters.';
    } else if (usernameStatus === 'taken') {
      nextErrors.username = 'Username is already taken.';
    }
    if (!EMAIL_RE.test(email.trim().toLowerCase())) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (!acceptedTerms) {
      setFormError('Please accept the Terms & Conditions to continue.');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { name: cleanName, full_name: cleanName },
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      });
      if (error) throw error;

      if (data.session) {
        // Sync initial profile name when immediate session is returned
        await fetch('/api/users/me/profile', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${data.session.access_token}`,
          },
          body: JSON.stringify({ name: cleanName }),
        }).catch(() => {});
        showToast('Account created! Welcome to Animyx.', 'success');
        navigate('/dashboard', { replace: true });
      } else {
        showToast('Check your email to confirm your account.', 'info');
        navigate('/signin', { replace: true });
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Sign up failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Create your account"
      title="Join Animyx"
      subtitle={
        <>
          Already have an account?{' '}
          <Link to="/signin" className="font-medium text-[var(--brand-accent)] hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {formError && (
        <div
          role="alert"
          aria-live="polite"
          className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300"
        >
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Input
          label="Username"
          type="text"
          autoComplete="username"
          placeholder="otaku_kun"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          error={errors.username ?? (usernameStatus === 'taken' ? 'Username is already taken.' : undefined)}
          leftIcon={<User className="h-4 w-4" />}
          rightElement={
            usernameStatus === 'checking' ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--text-muted)]" aria-label="Checking availability" />
            ) : usernameStatus === 'available' ? (
              <Check className="h-4 w-4 text-emerald-400" aria-label="Username available" />
            ) : usernameStatus === 'taken' ? (
              <X className="h-4 w-4 text-red-400" aria-label="Username taken" />
            ) : null
          }
          required
        />

        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          leftIcon={<Mail className="h-4 w-4" />}
          required
        />

        <div className="space-y-2">
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Minimum 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            leftIcon={<Lock className="h-4 w-4" />}
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
            required
          />
          {password.length > 0 && (
            <div className="space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full transition-all duration-200 ${strength.color}`}
                  style={{ width: `${Math.max(1, strength.score) * 25}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">Strength: {strength.label}</p>
            </div>
          )}
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)] select-none">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-[var(--border-subtle)] accent-[var(--brand-primary)]"
          />
          <span>
            I agree to the{' '}
            <button
              type="button"
              onClick={() => setTermsOpen(true)}
              className="font-medium text-[var(--brand-accent)] hover:underline"
            >
              Terms &amp; Conditions
            </button>
          </span>
        </label>

        <Button type="submit" className="w-full" loading={loading}>
          Create Account
        </Button>
      </form>

      <Modal
        open={termsOpen}
        onClose={() => setTermsOpen(false)}
        title="Terms & Conditions"
        description="Animyx Community Guidelines & Privacy"
      >
        <div className="space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          <p>
            Animyx stores your anime watchlist, ratings, and notification preferences securely in Supabase so you can
            sync across devices.
          </p>
          <p>
            You can export or permanently delete your account and all synced data at any time from the Settings and Data
            pages.
          </p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => setTermsOpen(false)}>
            Close
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setAcceptedTerms(true);
              setTermsOpen(false);
            }}
          >
            Accept
          </Button>
        </div>
      </Modal>
    </AuthLayout>
  );
}
