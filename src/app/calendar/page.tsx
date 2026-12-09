import { Suspense } from 'react';
import { getUpcomingAnime, getWeeklyAiringSchedule } from '@/lib/anilist/client';
import { CalendarClient, type ScheduleDay } from '@/components/calendar/CalendarClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';

export const dynamic = 'force-dynamic';

const DAY_LIST: ScheduleDay[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

function getNowSec() {
  return Math.floor(Date.now() / 1000);
}

async function CalendarSection({ day }: { day: ScheduleDay }) {
  // Fetch a 7-day window centered around today (1 day back, 6 days forward)
  const nowSec = getNowSec();
  const startUnix = nowSec - 86400;
  const endUnix = nowSec + 6 * 86400;

  const [scheduleRes, upcomingRes] = await Promise.allSettled([
    getWeeklyAiringSchedule(startUnix, endUnix),
    getUpcomingAnime(18),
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
  return (
    <CalendarClient
      initialDay={day}
      initialEntries={scheduleRes.value}
      initialUpcoming={upcoming}
      upcomingError={upcomingError}
    />
  );
}

export default function CalendarPage() {
  const today = DAY_LIST[new Date().getDay()] ?? 'monday';

  return (
    <Suspense fallback={<AnimeRowSkeleton count={6} />}>
      <CalendarSection day={today} />
    </Suspense>
  );
}
