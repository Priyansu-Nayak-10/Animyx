import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

interface SectionHeaderProps {
  title: string;
  subtitle: string;
  href?: string;
  linkLabel?: string;
  rightSlot?: ReactNode;
}

export function SectionHeader({
  title,
  subtitle,
  href,
  linkLabel = 'View all',
  rightSlot,
}: SectionHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="font-heading text-xl font-bold text-text sm:text-2xl">{title}</h2>
        <p className="mt-0.5 text-xs text-muted sm:text-sm">{subtitle}</p>
      </div>
      {(rightSlot || href) && (
        <div className="flex flex-wrap items-center gap-3">
          {rightSlot}
          {href && (
            <Link
              href={href}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-accent transition-colors hover:text-accent-pink sm:text-sm"
            >
              <span>{linkLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
