'use client';

import { forwardRef, useState, type ReactNode } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

function computePasswordScore(password: string): {
  score: number;
  label: string;
} {
  if (!password) return { score: 0, label: '' };
  const checks = [
    password.length >= 8,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password) || password.length >= 12,
  ];
  const score = checks.filter(Boolean).length;
  if (password.length < 8) return { score, label: 'Too short' };
  const labels = ['Weak', 'Weak', 'Fair', 'Good', 'Strong'];
  return { score, label: labels[score] ?? 'Weak' };
}

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  placeholder: string;
  error?: string;
  errorId: string;
  disabled?: boolean;
  labelRight?: ReactNode;
  showStrength?: boolean;
}

export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
  function PasswordField(
    {
      id,
      label,
      value,
      onChange,
      autoComplete,
      placeholder,
      error,
      errorId,
      disabled = false,
      labelRight,
      showStrength = false,
    },
    ref,
  ) {
    const [visible, setVisible] = useState(false);
    const { score, label: strengthLabel } = computePasswordScore(value);

    return (
      <div className="mb-[18px]">
        <div className="mb-2 flex items-center justify-between">
          <label htmlFor={id} className="text-[0.8rem] font-semibold text-[#d9d5f2]">
            {label}
          </label>
          {labelRight}
        </div>

        <div className="group relative">
          <Lock
            className={cn(
              'pointer-events-none absolute top-1/2 left-4 h-[18px] w-[18px] -translate-y-1/2 transition-colors motion-reduce:transition-none',
              error
                ? 'text-[#fb7185]'
                : 'text-[#7a76a0] group-focus-within:text-[#c4b5fd]',
            )}
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <input
            ref={ref}
            id={id}
            type={visible ? 'text' : 'password'}
            autoComplete={autoComplete}
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              'h-[54px] w-full rounded-[14px] border bg-[#0d0d15] pr-12 pl-12 text-[0.95rem] text-[#f5f3ff] placeholder:text-[#8682a8] outline-none transition-all disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none',
              error
                ? 'border-[#fb7185] shadow-[0_0_0_4px_rgba(251,113,133,0.14)]'
                : 'border-[rgba(196,181,253,0.12)] hover:border-[rgba(124,58,237,0.5)] focus:border-[#7c3aed] focus:shadow-[0_0_0_4px_rgba(124,58,237,0.25)]',
            )}
          />
          <button
            type="button"
            disabled={disabled}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-pressed={visible}
            onClick={() => setVisible((v) => !v)}
            className="absolute top-1/2 right-2 grid h-[38px] w-[38px] -translate-y-1/2 place-items-center rounded-[10px] text-[#7a76a0] transition-colors hover:bg-[rgba(124,58,237,0.18)] hover:text-[#c4b5fd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] disabled:opacity-50 cursor-pointer motion-reduce:transition-none"
          >
            {visible ? (
              <EyeOff className="h-[19px] w-[19px]" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Eye className="h-[19px] w-[19px]" strokeWidth={1.8} aria-hidden="true" />
            )}
          </button>
        </div>

        <p id={errorId} role="alert" className="mt-[7px] px-0.5 text-[0.76rem] text-[#fb7185]">
          {error || ''}
        </p>

        {showStrength && (
          <div className="mt-3 grid grid-cols-[repeat(4,1fr)_auto] items-center gap-2">
            {[0, 1, 2, 3].map((idx) => (
              <span
                key={idx}
                aria-hidden="true"
                className={cn(
                  'h-[5px] rounded-full transition-all duration-300 motion-reduce:transition-none',
                  value && idx < score
                    ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)] shadow-[0_0_10px_rgba(192,38,211,0.5)] motion-reduce:shadow-none'
                    : 'bg-white/[0.08]',
                )}
              />
            ))}
            <span
              aria-live="polite"
              className="min-w-[56px] text-right text-[0.74rem] font-semibold text-[#c4b5fd]"
            >
              {strengthLabel}
            </span>
          </div>
        )}
      </div>
    );
  },
);
