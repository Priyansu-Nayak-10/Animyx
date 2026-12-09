import { Suspense } from 'react';
import { getWeeklyAiringSchedule } from '@/lib/anilist/client';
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

  let entries = null;
  try {
    entries = await getWeeklyAiringSchedule(startUnix, endUnix);
  } catch {
    return <SectionError title="Airing Calendar" />;
  }
  return <CalendarClient initialDay={day} initialEntries={entries} />;
}

export default function CalendarPage() {
  const today = DAY_LIST[new Date().getDay()] ?? 'monday';

  return (
    <Suspense fallback={<AnimeRowSkeleton count={6} />}>
      <CalendarSection day={today} />
    </Suspense>
  );
}
