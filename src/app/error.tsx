'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-2xl border border-[#2A2A38] bg-[#14141C] p-8 text-center">
      <h2 className="font-heading text-xl font-semibold text-[#F2F2F7]">Something went wrong</h2>
      <p className="mt-2 max-w-md text-sm text-[#9A9AB0]">
        {error.message || 'Could not load data right now. Please try again.'}
      </p>
      <button
        type="button"
        onClick={reset}
        className="accent-gradient mt-5 min-h-11 rounded-xl px-5 text-sm font-semibold text-white cursor-pointer"
      >
        Try again
      </button>
    </div>
  );
}
