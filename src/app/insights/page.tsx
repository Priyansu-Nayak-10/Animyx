import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getInsightsDashboardAction } from '@/lib/actions/profile';
import { InsightsClient } from '@/components/insights/InsightsClient';
import { SectionError } from '@/components/ui/SectionError';
import InsightsLoading from './loading';

export const metadata: Metadata = {
  title: 'Insights',
  description: 'Your anime library breakdown, watch stats, genres, and studios.',
};

export const dynamic = 'force-dynamic';

async function InsightsContent() {
  const res = await getInsightsDashboardAction();

  if (res.error === 'Not authenticated') {
    redirect('/login?next=/insights');
  }

  if (res.error || !res.data) {
    return (
      <SectionError
        title="Insights"
        message={res.error || 'Could not load insights right now.'}
      />
    );
  }

  return <InsightsClient data={res.data} />;
}

export default function InsightsPage() {
  return (
    <Suspense fallback={<InsightsLoading />}>
      <InsightsContent />
    </Suspense>
  );
}
