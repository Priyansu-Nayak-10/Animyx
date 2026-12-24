'use client';

interface AuthSubmitButtonProps {
  label: string;
  loadingLabel: string;
  loading: boolean;
}

export function AuthSubmitButton({
  label,
  loadingLabel,
  loading,
}: AuthSubmitButtonProps) {
  return (
    <div className="mt-6 [filter:drop-shadow(0_8px_22px_rgba(192,38,211,0.5))] transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transform-none motion-reduce:filter-none">
      <button
        type="submit"
        disabled={loading}
        style={{
          clipPath:
            'polygon(0 0, 100% 0, 100% calc(100% - 16px), calc(100% - 16px) 100%, 0 100%)',
        }}
        className="group relative h-14 w-full overflow-hidden rounded-tl-[14px] rounded-tr-[14px] rounded-bl-[14px] bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-base font-semibold tracking-[0.04em] text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -left-[60%] w-[40%] -skew-x-[20deg] bg-[linear-gradient(100deg,transparent,rgba(255,255,255,0.3),transparent)] transition-[left] duration-700 group-hover:left-[130%] motion-reduce:hidden"
        />
        {loading && (
          <span
            aria-hidden="true"
            className="mr-2.5 inline-block h-[18px] w-[18px] animate-spin rounded-full border-2 border-white/40 border-t-white align-[-3px] motion-reduce:animate-none"
          />
        )}
        <span className="relative z-10">{loading ? loadingLabel : label}</span>
      </button>
    </div>
  );
}
