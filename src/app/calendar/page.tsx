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

async function CalendarSection({ day }: { day: ScheduleDay }) {
  // Fetch a 7-day window centered around today (1 day back, 6 days forward)
  const nowSec = Math.floor(Date.now() / 1000);
  const startUnix = nowSec - 86400;
  const endUnix = nowSec + 6 * 86400;

  try {
    const entries = await getWeeklyAiringSchedule(startUnix, endUnix);
    return <CalendarClient initialDay={day} initialEntries={entries} />;
  } catch {
    return <SectionError title="Airing Calendar" />;
  }
}

export default function CalendarPage() {
  const today = DAY_LIST[new Date().getDay()] ?? 'monday';

  return (
    <Suspense fallback={<AnimeRowSkeleton count={6} />}>
      <CalendarSection day={today} />
    </Suspense>
  );
}
