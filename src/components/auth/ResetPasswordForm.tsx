'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/Toast';
import { PasswordField } from './PasswordField';
import { AuthSubmitButton } from './AuthSubmitButton';

interface ResetPasswordFormProps {
  hasSession: boolean;
}

export function ResetPasswordForm({ hasSession }: ResetPasswordFormProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [passwordErr, setPasswordErr] = useState('');
  const [confirmErr, setConfirmErr] = useState('');
  const [note, setNote] = useState('');

  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  if (!hasSession) {
    return (
      <div>
        <p className="mb-1.5 text-[0.72rem] tracking-[0.2em] text-[#7a76a0] uppercase">
          PASSWORD RESET
        </p>
        <h1 className="font-ax-display m-0 bg-[linear-gradient(90deg,#ffffff,#c4b5fd_55%,#e879f9)] bg-clip-text text-[2.8rem] leading-none tracking-[0.04em] text-transparent min-[960px]:text-[3.4rem]">
          Link expired
        </h1>
        <div
          role="alert"
          className="mt-5 rounded-[18px] border border-[rgba(251,113,133,0.3)] bg-[#13131c] p-6"
        >
          <p className="text-[0.95rem] leading-relaxed text-[#f5f3ff]">
            This reset link has expired or was already used.
          </p>
          <Link
            href="/forgot-password"
            className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-sm font-semibold text-white transition-opacity hover:opacity-95"
          >
            Request a new reset link
          </Link>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordErr('');
    setConfirmErr('');
    setNote('');

    let firstInvalid: HTMLInputElement | null = null;
    if (!password) {
      setPasswordErr('New password is required.');
      firstInvalid = passwordRef.current;
    } else if (password.length < 8) {
      setPasswordErr('Use at least 8 characters.');
      firstInvalid = passwordRef.current;
    }

    if (!confirm) {
      setConfirmErr('Please confirm your new password.');
      if (!firstInvalid) firstInvalid = confirmRef.current;
    } else if (password && confirm !== password) {
      setConfirmErr('Passwords do not match.');
      if (!firstInvalid) firstInvalid = confirmRef.current;
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    if (!isSupabaseConfigured()) {
      setNote('Authentication is not configured for this environment.');
      return;
    }

    let navigating = false;
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        const msg = (error.message || '').toLowerCase();
        const code = (error.code || '').toLowerCase();
        setPassword('');
        setConfirm('');
        if (code === 'weak_password' || msg.includes('password')) {
          setPasswordErr(error.message);
          passwordRef.current?.focus();
          return;
        }
        setNote('Could not update password. Please request a new reset link.');
        return;
      }

      navigating = true;
      showToast('Password updated successfully', 'success');
      router.replace('/');
      router.refresh();
    } catch {
      setPassword('');
      setConfirm('');
      setNote('Something went wrong. Please try again.');
    } finally {
      if (!navigating) setLoading(false);
    }
  };

  return (
    <div>
      <p className="mb-1.5 text-[0.72rem] tracking-[0.2em] text-[#7a76a0] uppercase">
        PASSWORD RESET
      </p>
      <h1 className="font-ax-display m-0 bg-[linear-gradient(90deg,#ffffff,#c4b5fd_55%,#e879f9)] bg-clip-text text-[2.8rem] leading-none tracking-[0.04em] text-transparent min-[960px]:text-[3.4rem]">
        Set new password
      </h1>
      <p className="mt-2.5 text-[0.95rem] leading-[1.5] text-[#a9a4cc]">
        Choose a strong password for your Animyx account.
      </p>

      <form onSubmit={handleSubmit} noValidate aria-busy={loading} className="mt-[26px]">
        <PasswordField
          ref={passwordRef}
          id="reset-password"
          label="New password"
          value={password}
          disabled={loading}
          onChange={(val) => {
            setPassword(val);
            if (passwordErr) setPasswordErr('');
          }}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          error={passwordErr}
          errorId="reset-password-error"
          showStrength
        />

        <PasswordField
          ref={confirmRef}
          id="reset-confirm"
          label="Confirm password"
          value={confirm}
          disabled={loading}
          onChange={(val) => {
            setConfirm(val);
            if (confirmErr) setConfirmErr('');
          }}
          autoComplete="new-password"
          placeholder="Re-enter your password"
          error={confirmErr}
          errorId="reset-confirm-error"
        />

        <AuthSubmitButton label="Update password" loadingLabel="Updating…" loading={loading} />

        <p
          role={note ? 'alert' : undefined}
          aria-live="polite"
          className="mt-3.5 min-h-[1em] text-center text-[0.78rem] text-[#fb7185]"
        >
          {note}
        </p>
      </form>
    </div>
  );
}
