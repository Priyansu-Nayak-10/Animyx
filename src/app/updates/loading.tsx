import { Skeleton } from '@/components/ui/Skeletons';

export default function UpdatesLoading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-[132px] w-full rounded-[24px]" />
      <Skeleton className="h-12 w-full rounded-2xl" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </div>
  );
}
