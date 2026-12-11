import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getStudiosAndCreators } from '@/lib/anilist/features';
import { StudiosClient } from '@/components/studios/StudiosClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';

export const metadata: Metadata = {
  title: 'Studios & Creators',
};

async function StudiosSection() {
  let data: Awaited<ReturnType<typeof getStudiosAndCreators>> | null = null;
  try {
    data = await getStudiosAndCreators();
  } catch {
    data = null;
  }

  if (!data) {
    return (
      <SectionError
        title="Studios & Creators"
        message="Can't reach the anime service right now."
      />
    );
  }

  return <StudiosClient studios={data.studios} creators={data.creators} />;
}

export default function StudiosPage() {
  return (
    <Suspense fallback={<AnimeRowSkeleton count={8} />}>
      <StudiosSection />
    </Suspense>
  );
}
