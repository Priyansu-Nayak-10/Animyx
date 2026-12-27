import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Studios & Creators',
  description: 'Browse anime studios and creators on Animyx.',
};

export default async function StudiosRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (Array.isArray(v)) {
      if (v[0]) next.set(k, v[0]);
    } else if (typeof v === 'string' && v) {
      next.set(k, v);
    }
  }
  if (!next.has('tab')) {
    const isCreator = slug?.[0]?.toLowerCase() === 'creators';
    next.set('tab', isCreator ? 'creators' : 'studios');
  }
  redirect(`/explore?${next.toString()}`);
}
