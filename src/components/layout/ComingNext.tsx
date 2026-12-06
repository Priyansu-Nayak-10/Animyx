import Link from 'next/link';
import { Sparkles } from 'lucide-react';

export function ComingNext({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center rounded-2xl border border-dashed border-[#2A2A38] bg-[#14141C] px-6 py-12 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1C1C27] text-[#A78BFA]">
        <Sparkles className="h-6 w-6" aria-hidden="true" />
      </div>
      <span className="rounded-full border border-[#2A2A38] bg-[#1C1C27] px-3 py-1 text-[11px] font-medium text-[#E879F9]">
        Coming next
      </span>
      <h1 className="font-heading mt-4 text-2xl font-bold text-[#F2F2F7]">{title}</h1>
      <p className="mt-2 max-w-md text-sm text-[#9A9AB0]">{description}</p>
      <Link
        href="/discover"
        className="accent-gradient mt-6 inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-semibold text-white"
      >
        Explore Discover
      </Link>
    </div>
  );
}
