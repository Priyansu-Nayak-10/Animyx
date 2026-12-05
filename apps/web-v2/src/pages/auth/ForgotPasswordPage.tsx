import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail } from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button, Input } from '../../components/ui';
import { supabase } from '../../lib/supabase';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!EMAIL_RE.test(email.trim().toLowerCase())) {
      setError('Enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetError) throw resetError;
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reset link.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Account recovery"
      title="Reset your password"
      subtitle={
        <>
          Remembered it?{' '}
          <Link to="/signin" className="font-medium text-[var(--brand-accent)] hover:underline">
            Back to Sign In
          </Link>
        </>
      }
    >
      {sent ? (
        <div className="space-y-4 py-2 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Check your inbox</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              We sent a password reset link to <span className="text-[var(--text-primary)]">{email.trim()}</span>.
            </p>
          </div>
          <Link to="/signin" className="block">
            <Button variant="secondary" className="w-full">
              Return to Sign In
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
            leftIcon={<Mail className="h-4 w-4" />}
            required
          />
          <Button type="submit" className="w-full" loading={loading}>
            Send Reset Link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
