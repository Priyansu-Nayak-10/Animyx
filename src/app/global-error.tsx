'use client';

import { AlertCircle, RotateCw } from 'lucide-react';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" className="dark">
      <body className="flex min-h-screen items-center justify-center bg-[#0B0B10] p-6 text-[#F2F2F7] antialiased">
        <div className="flex w-full max-w-md flex-col items-center rounded-2xl border border-[#F87171]/30 bg-[#14141C] p-8 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F87171]/15 text-[#F87171]">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold">Can&apos;t reach the anime service right now</h1>
          <p className="mt-2 text-sm text-[#9A9AB0]">
            A critical error occurred. Please try reloading the application.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#C026D3] px-5 text-sm font-semibold text-white cursor-pointer"
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      </body>
    </html>
  );
}
