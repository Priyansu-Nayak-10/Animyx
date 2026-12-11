import { redirect } from 'next/navigation';

export default async function DiscoverRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (Array.isArray(v)) {
      if (v[0]) next.set(k, v[0]);
    } else if (typeof v === 'string' && v) {
      next.set(k, v);
    }
  }
  const qs = next.toString();
  redirect(qs ? `/explore?${qs}` : '/explore');
}
