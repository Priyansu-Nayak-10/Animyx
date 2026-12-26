'use server';

import { revalidateTag } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUser } from '@/lib/auth/roles';
import { getStudiosAndCreators } from '@/lib/anilist/features';
import {
  DAILY_OVERDUE_MS,
  DUBS_OVERDUE_MS,
  EPISODES_OVERDUE_MS,
  sanitizeErrorText,
  SEQUELS_OVERDUE_MS,
} from '@/lib/notifications/failureWarning';

export interface AdminJobRunItem {
  job: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  alertsSent: number;
  alertsFailed: number;
  errorMessage: string | null;
  overdue: boolean;
}

export interface AdminDeliveryItem {
  id: number;
  type: string;
  createdAt: string;
  sentAt: string;
  latencySec: number;
}

export interface AdminErrorItem {
  id: number;
  source: string;
  job: string | null;
  message: string;
  createdAt: string;
}

export interface AdminDashboardData {
  jobs: AdminJobRunItem[];
  recentDeliveries: AdminDeliveryItem[];
  errors: AdminErrorItem[];
}

function redactAdminText(raw: string | null | undefined): string {
  if (!raw) return '';
  return sanitizeErrorText(raw)
    .replace(/\bchat[_ ]?id[:=\s]*-?\d+\b/gi, 'chat_id=[REDACTED]')
    .replace(/\b\d{7,}\b/g, '[ID]');
}

export async function getAdminDashboardAction(): Promise<{
  data?: AdminDashboardData;
  error?: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };
  if (!isAdminUser(user)) return { error: 'Forbidden' };

  const admin = createAdminClient();
  const jobTypes = ['episodes', 'daily', 'sequels', 'dubs', 'digest', 'watchdog'] as const;
  const overdueThresholds: Record<(typeof jobTypes)[number], number> = {
    episodes: EPISODES_OVERDUE_MS,
    daily: DAILY_OVERDUE_MS,
    sequels: SEQUELS_OVERDUE_MS,
    dubs: DUBS_OVERDUE_MS,
    digest: 2 * 60 * 60 * 1000,
    watchdog: 60 * 60 * 1000,
  };

  const [jobResults, deliveriesRes, errorsRes] = await Promise.all([
    Promise.all(
      jobTypes.map((job) =>
        admin
          .from('cron_job_runs')
          .select('job, status, started_at, finished_at, alerts_sent, alerts_failed, error_message')
          .eq('job', job)
          .order('started_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ),
    ),
    admin
      .from('alerts')
      .select('id, type, created_at, sent_at')
      .eq('status', 'sent')
      .not('sent_at', 'is', null)
      .order('sent_at', { ascending: false })
      .limit(10),
    admin
      .from('error_log')
      .select('id, source, job, message, created_at')
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  const nowMs = Date.now();
  const jobs: AdminJobRunItem[] = jobTypes.map((job, idx) => {
    const row = jobResults[idx]?.data as {
      job?: string;
      status?: string;
      started_at?: string;
      finished_at?: string | null;
      alerts_sent?: number;
      alerts_failed?: number;
      error_message?: string | null;
    } | null;
    if (!row) {
      return {
        job,
        status: 'never',
        startedAt: '',
        finishedAt: null,
        alertsSent: 0,
        alertsFailed: 0,
        errorMessage: null,
        overdue: true,
      };
    }
    const tsIso = String(row.finished_at ?? row.started_at ?? '');
    const tsMs = tsIso ? Date.parse(tsIso) : 0;
    const overdue = !tsMs || nowMs - tsMs > overdueThresholds[job];
    return {
      job: String(row.job ?? job),
      status: String(row.status ?? 'unknown'),
      startedAt: String(row.started_at ?? ''),
      finishedAt: row.finished_at ? String(row.finished_at) : null,
      alertsSent: Number(row.alerts_sent ?? 0),
      alertsFailed: Number(row.alerts_failed ?? 0),
      errorMessage: row.error_message ? redactAdminText(String(row.error_message)) : null,
      overdue,
    };
  });

  const recentDeliveries: AdminDeliveryItem[] = ((deliveriesRes.data ?? []) as Array<{
    id: number;
    type: string;
    created_at: string;
    sent_at: string;
  }>).map((d) => {
    const createdMs = Date.parse(d.created_at);
    const sentMs = Date.parse(d.sent_at);
    const latencySec =
      Number.isFinite(createdMs) && Number.isFinite(sentMs)
        ? Math.max(0, Math.round((sentMs - createdMs) / 1000))
        : 0;
    return {
      id: d.id,
      type: d.type,
      createdAt: d.created_at,
      sentAt: d.sent_at,
      latencySec,
    };
  });

  const errors: AdminErrorItem[] = ((errorsRes.data ?? []) as Array<{
    id: number;
    source: string;
    job: string | null;
    message: string;
    created_at: string;
  }>).map((e) => ({
    id: e.id,
    source: e.source,
    job: e.job ?? null,
    message: redactAdminText(e.message),
    createdAt: e.created_at,
  }));

  return { data: { jobs, recentDeliveries, errors } };
}

export async function refreshStudiosAndCreatorsCacheAction(): Promise<{
  ok?: boolean;
  studiosCount?: number;
  creatorsCount?: number;
  error?: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };
  if (!isAdminUser(user)) return { error: 'Forbidden' };

  try {
    // Fetch fresh data first (respecting AniList pace gate); only invalidate cache tag on success
    const fresh = await getStudiosAndCreators({ bypassCache: true });
    if (fresh.studios.length === 0 && fresh.creators.length === 0) {
      return { error: 'AniList returned an empty list; kept the existing cached list.' };
    }
    revalidateTag('studios-and-creators', 'max');
    return {
      ok: true,
      studiosCount: fresh.studios.length,
      creatorsCount: fresh.creators.length,
    };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? `Refresh failed (${sanitizeErrorText(err.message)}). Kept the existing cached list.`
          : 'Refresh failed. Kept the existing cached list.',
    };
  }
}
