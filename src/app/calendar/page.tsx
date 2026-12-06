import { getWeeklySchedule, type ScheduleDay } from '@/lib/jikan/client';
import type { JikanAnime } from '@/lib/jikan/types';
import { CalendarClient } from '@/components/calendar/CalendarClient';

const DAY_LIST: ScheduleDay[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

export default async function CalendarPage() {
  const today = DAY_LIST[new Date().getDay()] ?? 'monday';
  let items: JikanAnime[] = [];
  try {
    items = await getWeeklySchedule(today);
  } catch {
    items = [];
  }

  return <CalendarClient initialDay={today} initialItems={items} />;
}
