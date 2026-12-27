import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getStudiosAndCreators } from '@/lib/anilist/features';
import { toStudioSlug } from '@/lib/anilist/studioSlug';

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

  const first = slug?.[0]?.toLowerCase();
  const isCreator = first === 'creators';
  if (!next.has('tab')) {
    next.set('tab', isCreator ? 'creators' : 'studios');
  }

  if (!isCreator) {
    const rawStudioSlug = first === 'studios' ? slug?.[1] : slug?.[0];
    if (rawStudioSlug) {
      let decoded = rawStudioSlug;
      try {
        decoded = decodeURIComponent(rawStudioSlug);
      } catch {
        // Keep raw slug if malformed
      }
      const targetSlug = toStudioSlug(decoded);
      if (targetSlug) {
        try {
          const { studios } = await getStudiosAndCreators();
          const match = studios.find(
            (s) =>
              toStudioSlug(s.name) === targetSlug ||
              s.name.toLowerCase() === decoded.toLowerCase(),
          );
          if (match) {
            next.set('entity', String(match.id));
          } else if (!next.has('q')) {
            next.set('q', decoded.replace(/-/g, ' '));
          }
        } catch {
          if (!next.has('q')) {
            next.set('q', decoded.replace(/-/g, ' '));
          }
        }
      }
    }
  }

  redirect(`/explore?${next.toString()}`);
}
