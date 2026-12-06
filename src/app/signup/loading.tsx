import { Skeleton } from '@/components/ui/Skeletons';

export default function AuthLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-6">
      <Skeleton className="h-[480px] w-full max-w-md rounded-2xl" />
    </div>
  );
}
