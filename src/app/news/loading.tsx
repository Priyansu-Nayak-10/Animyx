import { Skeleton } from '@/components/ui/Skeletons';

export default function NewsLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-9 w-44 rounded-xl" />
        <Skeleton className="h-4 w-32 rounded-lg" />
        <Skeleton className="h-3 w-28 rounded-lg" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Skeleton className="h-[260px] w-full rounded-[24px] lg:col-span-7 lg:h-[400px]" />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:col-span-5 lg:h-[400px] lg:grid-cols-1 lg:grid-rows-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-2xl lg:h-full" />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-32 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
