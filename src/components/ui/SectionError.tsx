'use client';

import { useRouter } from 'next/navigation';
import { ErrorState } from './ErrorState';

interface SectionErrorProps {
  title?: string;
  message?: string;
}

export function SectionError({
  title,
  message = "Can't reach the anime service right now",
}: SectionErrorProps) {
  const router = useRouter();

  return (
    <section className="space-y-3">
      {title && <h2 className="font-heading text-xl font-bold text-text">{title}</h2>}
      <ErrorState
        title={message}
        message="Your navigation and library are still safe. Try refreshing this section."
        onRetry={() => router.refresh()}
      />
    </section>
  );
}
