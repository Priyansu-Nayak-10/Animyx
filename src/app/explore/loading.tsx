import { AnimeRowSkeleton, Skeleton } from '@/components/ui/Skeletons';

export default function ExploreLoading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-[132px] w-full rounded-[24px]" />
      <div className="flex gap-2">
        <Skeleton className="h-10 w-24 rounded-xl" />
        <Skeleton className="h-10 w-24 rounded-xl" />
        <Skeleton className="h-10 w-24 rounded-xl" />
      </div>
      <Skeleton className="h-14 w-full rounded-2xl" />
      <AnimeRowSkeleton count={10} />
    </div>
  );
}
