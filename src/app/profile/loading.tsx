import { Skeleton } from '@/components/ui/Skeletons';

export default function ProfileLoading() {
  return (
    <div className="w-full space-y-5">
      {/* ProfileHero */}
      <Skeleton className="h-[104px] w-full rounded-[20px]" />
      {/* ProfileTabs */}
      <div className="flex gap-2">
        <Skeleton className="h-10 w-28 rounded-xl" />
        <Skeleton className="h-10 w-28 rounded-xl" />
      </div>
      {/* Settings cards */}
      <div className="space-y-4">
        <Skeleton className="h-48 w-full rounded-[20px]" />
        <Skeleton className="h-48 w-full rounded-[20px]" />
      </div>
    </div>
  );
}
