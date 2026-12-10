import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-2xl bg-elevated', className)}
    />
  );
}

export function HeroSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface p-6 md:p-10">
      <div className="flex min-h-[340px] flex-col justify-end space-y-4 md:min-h-[360px] md:justify-center">
        <Skeleton className="h-7 w-32 rounded-full" />
        <Skeleton className="h-10 w-3/4 max-w-xl rounded-xl" />
        <Skeleton className="h-4 w-64 rounded-lg" />
        <Skeleton className="h-14 w-full max-w-xl rounded-xl" />
        <div className="flex gap-3 pt-1">
          <Skeleton className="h-11 w-36 rounded-xl" />
          <Skeleton className="h-11 w-28 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function AnimeCardSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="ax-cut-poster aspect-[2/3] w-full rounded-none" />
      <Skeleton className="h-4 w-4/5 rounded-lg" />
      <Skeleton className="h-3 w-1/2 rounded-lg" />
    </div>
  );
}

export function AnimeRowSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="space-y-4">
      <Skeleton className="h-6 w-40 rounded-lg" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {Array.from({ length: count }).map((_, i) => (
          <AnimeCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-72 w-full rounded-2xl" />
      <div className="grid gap-6 md:grid-cols-[200px_1fr]">
        <Skeleton className="aspect-[2/3] w-40 rounded-2xl md:w-full" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-2/3 rounded-xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-11 w-64 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function ListRowsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-8 w-44 rounded-xl" />
        <Skeleton className="h-11 w-24 rounded-xl" />
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-11 w-28 shrink-0 rounded-xl" />
        ))}
      </div>
      <div className="space-y-3">
        {Array.from({ length: count }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

export function GridCardsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-8 w-44 rounded-xl" />
        <Skeleton className="h-11 w-32 rounded-xl" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: count }).map((_, i) => (
          <Skeleton key={i} className="h-56 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
