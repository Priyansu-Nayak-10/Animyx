'use client';

import { useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ErrorState } from '@/components/ui/ErrorState';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      console.error('[app/error]', error);
    }
  }, [error]);

  const handleRetry = () => {
    if (isPending) return;
    startTransition(() => {
      router.refresh();
      reset();
    });
  };

  return (
    <div className="mx-auto flex min-h-[55vh] max-w-lg items-center justify-center py-8">
      <div className="w-full">
        <ErrorState
          title="Can't reach the anime service right now"
          message="Something went wrong while loading this page. Your library and navigation are still safe."
          onRetry={handleRetry}
          retryLabel={isPending ? 'Retrying…' : 'Retry'}
        />
      </div>
    </div>
  );
}
