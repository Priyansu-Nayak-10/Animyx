import type { ButtonHTMLAttributes, ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

interface BaseGradientPillProps {
  children: ReactNode;
  active?: boolean;
  className?: string;
}

type GradientPillProps =
  | (BaseGradientPillProps & { href: string } & Omit<
        React.AnchorHTMLAttributes<HTMLAnchorElement>,
        'href' | 'className' | 'children'
      >)
  | (BaseGradientPillProps & { href?: undefined } & Omit<
        ButtonHTMLAttributes<HTMLButtonElement>,
        'className' | 'children'
      >);

export function GradientPill({
  children,
  active = false,
  className,
  ...props
}: GradientPillProps) {
  const classes = cn(
    'inline-flex items-center justify-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer',
    active
      ? 'border-transparent bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_4px_16px_rgba(192,38,211,0.4)]'
      : 'border-[rgba(124,58,237,0.38)] bg-[rgba(124,58,237,0.16)] text-[var(--accent)] hover:border-transparent hover:bg-[linear-gradient(135deg,#7c3aed,#c026d3)] hover:text-white hover:shadow-[0_4px_16px_rgba(192,38,211,0.4)]',
    className,
  );

  if ('href' in props && typeof props.href === 'string') {
    const { href, ...anchorProps } = props;
    return (
      <Link href={href} className={classes} {...anchorProps}>
        {children}
      </Link>
    );
  }

  return (
    <button type="button" className={classes} {...(props as ButtonHTMLAttributes<HTMLButtonElement>)}>
      {children}
    </button>
  );
}
