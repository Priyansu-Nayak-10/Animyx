import { fetchAllAnimeNews } from '@/lib/news/fetchNews';
import { NewsClient } from '@/components/news/NewsClient';

export default async function NewsPage() {
  try {
    const { items } = await fetchAllAnimeNews();
    return <NewsClient items={items} />;
  } catch {
    return (
      <div className="rounded-2xl border border-status-dropped/35 bg-surface p-8 text-center">
        <h1 className="font-heading text-lg font-semibold text-text">Could not load anime news</h1>
        <p className="mt-1 text-sm text-muted">Public RSS feeds are temporarily unavailable. Please try again soon.</p>
      </div>
    );
  }
}
