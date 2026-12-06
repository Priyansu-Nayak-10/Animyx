'use client';

import { cn } from '@/lib/utils';

interface AlertToggleProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

export function AlertToggle({ label, description, checked, onChange }: AlertToggleProps) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 rounded-2xl border border-[#2A2A38] bg-[#14141C] px-4 py-3">
      <div>
        <p className="text-sm font-medium text-[#F2F2F7]">{label}</p>
        <p className="text-xs text-[#9A9AB0]">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors',
          checked ? 'accent-gradient border-transparent' : 'border-[#2A2A38] bg-[#1C1C27]',
        )}
      >
        <span
          className={cn(
            'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-6' : 'translate-x-1',
          )}
        />
      </button>
    </div>
  );
}
