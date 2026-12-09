import { Suspense } from 'react';
import { getUpcomingAnime, getWeeklyAiringSchedule } from '@/lib/anilist/client';
import { CalendarClient, type ScheduleDay } from '@/components/calendar/CalendarClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';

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
    return <SectionError title="Airing Calendar" />;
  }
  const upcoming = upcomingRes.status === 'fulfilled' ? upcomingRes.value : [];
  return <CalendarClient initialDay={day} initialEntries={scheduleRes.value} initialUpcoming={upcoming} />;
}

export default function CalendarPage() {
  const today = DAY_LIST[new Date().getDay()] ?? 'monday';

  return (
    <Suspense fallback={<AnimeRowSkeleton count={6} />}>
      <CalendarSection day={today} />
    </Suspense>
  );
}
