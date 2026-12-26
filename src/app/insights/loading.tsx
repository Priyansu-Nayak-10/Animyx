import { Skeleton } from '@/components/ui/Skeletons';

export default function InsightsLoading() {
  return (
    <div className="w-full space-y-5">
      {/* PageHero */}
      <Skeleton className="h-[132px] w-full rounded-[24px]" />

      {/* Row 1: 4 stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-[20px] sm:h-28" />
        ))}
      </div>

      {/* Row 2: Longest completed & Completion rate */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Skeleton className="h-40 w-full rounded-[20px]" />
        <Skeleton className="h-40 w-full rounded-[20px]" />
      </div>

      {/* Row 3: Library status & Coming up */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Skeleton className="h-52 w-full rounded-[20px]" />
        <Skeleton className="h-52 w-full rounded-[20px]" />
      </div>

      {/* Row 4: Top genres & Formats */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Skeleton className="h-60 w-full rounded-[20px]" />
        <Skeleton className="h-60 w-full rounded-[20px]" />
      </div>

      {/* Row 5: Episode length, Release year, Missing from series */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Skeleton className="h-56 w-full rounded-[20px]" />
        <Skeleton className="h-56 w-full rounded-[20px]" />
        <Skeleton className="h-56 w-full rounded-[20px]" />
      </div>

      {/* Row 6: Most watched studios full width */}
      <Skeleton className="h-48 w-full rounded-[20px]" />
    </div>
  );
}
