import { Suspense } from 'react';
import type { Metadata } from 'next';
import { fetchAllAnimeNews } from '@/lib/news/fetchNews';
import { NewsClient } from '@/components/news/NewsClient';
import { SectionError } from '@/components/ui/SectionError';
import { ListRowsSkeleton } from '@/components/ui/Skeletons';

export const metadata: Metadata = {
  title: 'News',
};

export const dynamic = 'force-dynamic';

async function NewsSection() {
  let news = null;
  try {
    news = await fetchAllAnimeNews();
  } catch {
    return <SectionError title="Anime News" message="Can't reach the anime news feeds right now" />;
  }
  return <NewsClient items={news.items} fetchedAt={news.fetchedAt} />;
}

export default function NewsPage() {
  return (
    <Suspense fallback={<ListRowsSkeleton count={6} />}>
      <NewsSection />
    </Suspense>
  );
}
