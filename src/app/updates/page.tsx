import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getAnimeUpdates } from '@/lib/anilist/features';
import { UpdatesClient } from '@/components/updates/UpdatesClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';

export const metadata: Metadata = {
  title: 'Updates',
};

export const dynamic = 'force-dynamic';

function getNowSec() {
  return Math.floor(Date.now() / 1000);
}

async function UpdatesSection() {
  const serverNowSec = getNowSec();
  let data: Awaited<ReturnType<typeof getAnimeUpdates>> | null = null;
  try {
    data = await getAnimeUpdates();
  } catch {
    data = null;
  }

  if (!data) {
    return (
      <SectionError
        title="Updates"
        message="Can't reach the anime service right now."
      />
    );
  }

  return (
    <UpdatesClient
      updates={data.updates}
      topEpisodes={data.topEpisodes}
      serverNowSec={serverNowSec}
    />
  );
}

export default function UpdatesPage() {
  return (
    <Suspense fallback={<AnimeRowSkeleton count={6} />}>
      <UpdatesSection />
    </Suspense>
  );
}
