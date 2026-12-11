import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getUpcomingAnime, getWeeklyAiringSchedule } from '@/lib/anilist/client';
import { getCharacterBirthdays } from '@/lib/anilist/features';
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
    getWeeklyAiringSchedule(startUnix, endUnix),
    getUpcomingAnime(18),
    getCharacterBirthdays(),
  ]);

  if (scheduleRes.status === 'rejected') {
    console.error('[calendar] getWeeklyAiringSchedule failed:', scheduleRes.reason);
    return <SectionError title="Airing Calendar" />;
  }
  if (upcomingRes.status === 'rejected') {
    console.error('[calendar] getUpcomingAnime failed:', upcomingRes.reason);
  }
  const upcoming = upcomingRes.status === 'fulfilled' ? upcomingRes.value : [];
  const upcomingError = upcomingRes.status === 'rejected';
  const birthdays = birthdaysRes.status === 'fulfilled' ? birthdaysRes.value : [];

  return (
    <CalendarClient
      initialServerNowSec={nowSec}
      initialEntries={scheduleRes.value}
      initialUpcoming={upcoming}
      initialBirthdays={birthdays}
      upcomingError={upcomingError}
    />
  );
}

export default function CalendarPage() {
  return (
    <Suspense fallback={<AnimeRowSkeleton count={6} />}>
      <CalendarSection />
    </Suspense>
  );
}
