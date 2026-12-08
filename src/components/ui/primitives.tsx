import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  LabelHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/utils';

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('rounded-2xl border border-border bg-card', className)}>
      {children}
    </div>
  );
}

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

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className,
}: {
  value: T;
  onChange: (next: T) => void;
  options: Array<SegmentedOption<T>>;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn('flex items-center gap-1 rounded-xl border border-border bg-card p-1', className)}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer',
              active ? 'bg-elevated text-accent' : 'text-muted hover:text-text',
            )}
          >
            {opt.icon}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface PillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

export function Pill({ active = false, className, type = 'button', ...props }: PillProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer',
        active
          ? 'border-accent/50 bg-accent-tint text-accent'
          : 'border-border bg-card text-muted hover:text-text',
        className,
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label className={cn('block text-xs font-medium text-label', className)} {...props} />
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-11 w-full rounded-[11px] border border-input-border bg-input-bg px-3.5 text-sm text-text placeholder:text-muted/70 transition-colors focus:border-accent focus:outline-none',
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'h-11 rounded-[11px] border border-input-border bg-input-bg px-3 text-xs text-text transition-colors focus:border-accent focus:outline-none',
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'w-full rounded-[11px] border border-input-border bg-input-bg p-3 text-sm text-text placeholder:text-muted/70 transition-colors focus:border-accent focus:outline-none',
        className,
      )}
      {...props}
    />
  );
}

export function ProgressBar({
  value,
  max = 100,
  className,
}: {
  value: number;
  max?: number;
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0;
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-elevated', className)}>
      <div
        className="accent-gradient h-full transition-all duration-200"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-xs font-medium text-label">{label}</p>
      <p className="mt-1 font-heading text-2xl font-bold text-text tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-muted">{sub}</p>}
    </div>
  );
}
