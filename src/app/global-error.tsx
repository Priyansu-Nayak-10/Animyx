'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" className="dark">
      <body className="flex min-h-screen items-center justify-center bg-[#0B0B10] p-6 text-[#F2F2F7] antialiased">
        <div className="w-full max-w-md rounded-2xl border border-[#2A2A38] bg-[#14141C] p-8 text-center">
          <h1 className="text-xl font-bold">Can&apos;t reach the anime service right now</h1>
          <p className="mt-2 text-sm text-[#9A9AB0]">
            A critical error occurred. Please try reloading the application.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#C026D3] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Retry
          </button>
        </div>
      </body>
    </html>
  );
}
