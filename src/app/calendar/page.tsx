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

function getCurrentWeekRangeSec() {
  const now = new Date();
  const utcDay = now.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMon = (utcDay + 6) % 7;
  const mondayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - diffToMon,
    0,
    0,
    0,
  );
  // +/- 1 day buffer around Monday 00:00 UTC .. Sunday 23:59 UTC for all user timezones
  const startUnix = Math.floor(mondayUtc / 1000) - 86400;
  const endUnix = Math.floor(mondayUtc / 1000) + 8 * 86400;
  return { startUnix, endUnix };
}

async function CalendarSection({ day }: { day: ScheduleDay }) {
  const { startUnix, endUnix } = getCurrentWeekRangeSec();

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
