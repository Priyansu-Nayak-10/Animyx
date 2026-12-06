import { AnimeRowSkeleton, HeroSkeleton } from '@/components/ui/Skeletons';

export default function HomeLoading() {
  return (
    <div className="space-y-10">
      <HeroSkeleton />
      <AnimeRowSkeleton count={6} />
      <AnimeRowSkeleton count={6} />
    </div>
  );
}
