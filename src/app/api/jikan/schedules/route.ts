import { NextResponse, type NextRequest } from 'next/server';
import { getWeeklySchedule, type ScheduleDay } from '@/lib/jikan/client';

const VALID_DAYS = new Set<ScheduleDay>([
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
]);

export async function GET(req: NextRequest) {
  const rawDay = (req.nextUrl.searchParams.get('day') || 'monday').toLowerCase() as ScheduleDay;
  const day = VALID_DAYS.has(rawDay) ? rawDay : 'monday';

  try {
    const data = await getWeeklySchedule(day);
    return NextResponse.json({ day, data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load schedule' },
      { status: 502 },
    );
  }
}
