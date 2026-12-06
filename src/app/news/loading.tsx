import { GridCardsSkeleton, Skeleton } from '@/components/ui/Skeletons';

export default function NewsLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-72 w-full rounded-2xl" />
      <GridCardsSkeleton count={6} />
    </div>
  );
}
