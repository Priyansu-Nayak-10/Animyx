import { Skeleton } from '@/components/ui/Skeletons';

export default function ContactLoading() {
  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <Skeleton className="h-8 w-36" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  );
}
