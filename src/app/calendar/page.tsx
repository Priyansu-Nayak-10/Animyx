import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getUpcomingAnimePage, getWeeklyAiringScheduleWithFallback } from '@/lib/anilist/client';
import { getCharacterBirthdays } from '@/lib/anilist/features';
import { formatLastUpdatedNote } from '@/lib/anilist/persistentCache';
import { CalendarClient } from '@/components/calendar/CalendarClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';

export const metadata: Metadata = {
  title: 'Calendar',
};

export const dynamic = 'force-dynamic';

function getNowSec() {
  return Math.floor(Date.now() / 1000);
}

async function CalendarSection() {
  const nowSec = getNowSec();
  // 1-day back buffer covers any user timezone; +7 days covers TODAY + next 6 days
  const startUnix = nowSec - 86400;
  const endUnix = nowSec + 7 * 86400;

  const [scheduleRes, upcomingRes, birthdaysRes] = await Promise.allSettled([
    getWeeklyAiringScheduleWithFallback(startUnix, endUnix),
    getUpcomingAnimePage(1, 18),
    getCharacterBirthdays(),
  ]);

  if (scheduleRes.status === 'rejected' || !scheduleRes.value.entries) {
    return <SectionError title="Airing Calendar" />;
  }
  if (upcomingRes.status === 'rejected') {
    console.error('[calendar] getUpcomingAnimePage failed:', upcomingRes.reason);
  }
  const upcoming = upcomingRes.status === 'fulfilled' ? upcomingRes.value.items : [];
  const upcomingTotalPages =
    upcomingRes.status === 'fulfilled' ? upcomingRes.value.totalPages : 1;
  const upcomingError = upcomingRes.status === 'rejected';
  const birthdays = birthdaysRes.status === 'fulfilled' ? birthdaysRes.value : [];

  return (
    <div className="space-y-2">
      {scheduleRes.value.fromCache && scheduleRes.value.updatedAt && (
        <p className="text-right text-xs text-muted">
          {formatLastUpdatedNote(scheduleRes.value.updatedAt)}
        </p>
      )}
      <CalendarClient
        initialServerNowSec={nowSec}
        initialEntries={scheduleRes.value.entries}
        initialUpcoming={upcoming}
        initialUpcomingTotalPages={upcomingTotalPages}
        initialBirthdays={birthdays}
        upcomingError={upcomingError}
      />
    </div>
  );
}

export default function CalendarPage() {
  return (
    <Suspense fallback={<AnimeRowSkeleton count={6} />}>
      <CalendarSection />
    </Suspense>
  );
}
