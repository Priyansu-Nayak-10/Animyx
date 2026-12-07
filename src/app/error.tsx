'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/components/ui/ErrorState';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      console.error('[app/error]', error);
    }
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[55vh] max-w-lg items-center justify-center py-8">
      <div className="w-full">
        <ErrorState
          title="Can't reach the anime service right now"
          message="Something went wrong while loading this page. Your library and navigation are still safe."
          onRetry={() => reset()}
        />
      </div>
    </div>
  );
}
