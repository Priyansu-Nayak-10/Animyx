import { Skeleton } from '@/components/ui/Skeletons';

export default function AuthLoading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-12 w-full rounded-[14px]" />
      <Skeleton className="h-10 w-2/3 rounded-xl" />
      <Skeleton className="h-14 w-full rounded-[14px]" />
      <Skeleton className="h-14 w-full rounded-[14px]" />
      <Skeleton className="h-14 w-full rounded-[14px]" />
    </div>
  );
}
