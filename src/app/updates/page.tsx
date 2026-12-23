import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getAnimeUpdatesWithFallback } from '@/lib/anilist/features';
import { formatLastUpdatedNote } from '@/lib/anilist/persistentCache';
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
  const { data, fromCache, updatedAt } = await getAnimeUpdatesWithFallback();

  if (!data) {
    return (
      <SectionError
        title="Updates"
        message="Can't reach the anime service right now."
      />
    );
  }

  return (
    <div className="space-y-2">
      {fromCache && updatedAt && (
        <p className="text-right text-xs text-muted">
          {formatLastUpdatedNote(updatedAt)}
        </p>
      )}
      <UpdatesClient
        updates={data.updates}
        topEpisodes={data.topEpisodes}
        serverNowSec={serverNowSec}
        fromCache={fromCache}
        updatedAt={updatedAt}
      />
    </div>
  );
}

export default function UpdatesPage() {
  return (
    <Suspense fallback={<AnimeRowSkeleton count={6} />}>
      <UpdatesSection />
    </Suspense>
  );
}
