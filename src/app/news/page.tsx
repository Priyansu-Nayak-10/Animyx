import { Suspense } from 'react';
import { fetchAllAnimeNews } from '@/lib/news/fetchNews';
import { NewsClient } from '@/components/news/NewsClient';
import { SectionError } from '@/components/ui/SectionError';
import { ListRowsSkeleton } from '@/components/ui/Skeletons';

async function NewsSection() {
  try {
    const { items, fetchedAt } = await fetchAllAnimeNews();
    return <NewsClient items={items} fetchedAt={fetchedAt} />;
  } catch {
    return <SectionError title="Anime News" message="Can't reach the anime news feeds right now" />;
  }
}

export default function NewsPage() {
  return (
    <Suspense fallback={<ListRowsSkeleton count={6} />}>
      <NewsSection />
    </Suspense>
  );
}
