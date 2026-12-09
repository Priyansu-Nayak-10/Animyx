import { permanentRedirect } from 'next/navigation';

export default async function ListDetailRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  permanentRedirect(`/library/lists/${id}`);
}
