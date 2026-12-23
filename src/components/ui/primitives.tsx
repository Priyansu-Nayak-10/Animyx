import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost' | 'danger' | 'danger-solid';
}

export function Button({
  variant = 'primary',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-[11px] px-4 text-sm font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50 cursor-pointer',
        variant === 'primary' && 'accent-gradient text-white shadow-sm hover:opacity-95',
        variant === 'ghost' &&
          'border border-border bg-elevated/70 text-text hover:border-accent/50 hover:bg-elevated',
        variant === 'danger' &&
          'border border-danger-border bg-danger-border/20 text-danger hover:bg-danger-border/35',
        variant === 'danger-solid' && 'bg-status-dropped text-bg hover:opacity-90',
        className,
      )}
      {...props}
    />
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  'aria-label': string;
  variant?: 'ghost' | 'danger' | 'subtle';
}

export function IconButton({
  variant = 'ghost',
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'flex min-h-11 min-w-11 items-center justify-center rounded-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-30 cursor-pointer',
        variant === 'ghost' &&
          'border border-border bg-elevated text-muted hover:border-accent/50 hover:text-text',
        variant === 'danger' &&
          'border border-border bg-elevated text-status-dropped hover:bg-status-dropped/10',
        variant === 'subtle' && 'text-muted hover:bg-white/5 hover:text-text',
        className,
      )}
      {...props}
    />
  );
}
