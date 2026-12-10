'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';

interface AuthModeToggleProps {
  active: 'login' | 'signup';
  nextPath: string;
}

export function AuthModeToggle({ active, nextPath }: AuthModeToggleProps) {
  const qs = nextPath && nextPath !== '/' ? `?next=${encodeURIComponent(nextPath)}` : '';

  return (
    <nav
      aria-label="Account"
      className="grid grid-cols-2 gap-1 rounded-[14px] border border-[rgba(196,181,253,0.12)] bg-[rgba(19,19,28,0.85)] p-1"
    >
      <Link
        href={`/login${qs}`}
        aria-current={active === 'login' ? 'page' : undefined}
        className={cn(
          'rounded-[10px] p-[11px] text-center text-[0.88rem] font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] motion-reduce:transition-none',
          active === 'login'
            ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_4px_16px_rgba(192,38,211,0.4)] motion-reduce:shadow-none'
            : 'text-[#7a76a0] hover:text-[#f5f3ff]',
        )}
      >
        Sign in
      </Link>
      <Link
        href={`/signup${qs}`}
        aria-current={active === 'signup' ? 'page' : undefined}
        className={cn(
          'rounded-[10px] p-[11px] text-center text-[0.88rem] font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] motion-reduce:transition-none',
          active === 'signup'
            ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_4px_16px_rgba(192,38,211,0.4)] motion-reduce:shadow-none'
            : 'text-[#7a76a0] hover:text-[#f5f3ff]',
        )}
      >
        Create account
      </Link>
    </nav>
  );
}
