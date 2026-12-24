import { Skeleton } from '@/components/ui/Skeletons';

export default function CalendarLoading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-[132px] w-full rounded-[24px]" />
      <div className="flex gap-2">
        <Skeleton className="h-10 w-36 rounded-xl" />
        <Skeleton className="h-10 w-36 rounded-xl" />
      </div>
      <Skeleton className="h-[360px] w-full rounded-2xl" />
    </div>
  );
}
