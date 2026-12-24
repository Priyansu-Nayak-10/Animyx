'use client';

import { forwardRef } from 'react';
import { Mail } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EmailFieldProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  errorId?: string;
  disabled?: boolean;
}

export const EmailField = forwardRef<HTMLInputElement, EmailFieldProps>(
  function EmailField(
    {
      id = 'auth-email',
      value,
      onChange,
      error,
      errorId = 'auth-email-error',
      disabled = false,
    },
    ref,
  ) {
    return (
      <div className="mb-[18px]">
        <div className="mb-2 flex items-center justify-between">
          <label htmlFor={id} className="text-[0.8rem] font-semibold text-[#d9d5f2]">
            Email
          </label>
        </div>
        <div className="group relative">
          <Mail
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
            type="email"
            autoComplete="email"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            placeholder="you@example.com"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              'h-[54px] w-full rounded-[14px] border bg-[#0d0d15] pr-4 pl-12 text-[0.95rem] text-[#f5f3ff] placeholder:text-[#8682a8] outline-none transition-all disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none',
              error
                ? 'border-[#fb7185] shadow-[0_0_0_4px_rgba(251,113,133,0.14)]'
                : 'border-[rgba(196,181,253,0.12)] hover:border-[rgba(124,58,237,0.5)] focus:border-[#7c3aed] focus:shadow-[0_0_0_4px_rgba(124,58,237,0.25)]',
            )}
          />
        </div>
        <p id={errorId} role="alert" className="mt-[7px] px-0.5 text-[0.76rem] text-[#fb7185]">
          {error || ''}
        </p>
      </div>
    );
  },
);
