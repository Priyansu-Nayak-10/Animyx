'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bell, Clock, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import type { AdminDashboardData } from '@/lib/actions/admin';
import { refreshStudiosAndCreatorsCacheAction } from '@/lib/actions/admin';
import { sendTelegramTestAction } from '@/lib/actions/alerts';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return `${dt.toLocaleString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })} UTC`;
}

export function AdminTab({ initialData }: { initialData: AdminDashboardData }) {
  const { showToast } = useToast();
  const [testingTg, setTestingTg] = useState(false);
  const [tgResult, setTgResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [refreshingCache, setRefreshingCache] = useState(false);
  const [cacheResult, setCacheResult] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSendTestTelegram = async () => {
    if (testingTg) return;
    setTestingTg(true);
    setTgResult(null);
    try {
      const res = await sendTelegramTestAction();
      if (res.error) {
        setTgResult({ ok: false, text: res.error });
        showToast(res.error, 'error');
      } else {
        setTgResult({ ok: true, text: 'Test alert sent to Developer bot.' });
        showToast('Test alert sent!', 'success');
      }
    } catch {
      const msg = 'Could not send test alert.';
      setTgResult({ ok: false, text: msg });
      showToast(msg, 'error');
    } finally {
      setTestingTg(false);
    }
  };

  const handleRefreshCache = async () => {
    if (refreshingCache) return;
    setRefreshingCache(true);
    setCacheResult(null);
    try {
      const res = await refreshStudiosAndCreatorsCacheAction();
      if (res.error) {
        setCacheResult({ ok: false, text: res.error });
        showToast(res.error, 'error');
      } else {
        const msg = `Refreshed ${res.studiosCount ?? 0} studios and ${res.creatorsCount ?? 0} creators.`;
        setCacheResult({ ok: true, text: msg });
        showToast(msg, 'success');
      }
    } catch {
      const msg = 'Refresh failed. Kept the existing cached list.';
      setCacheResult({ ok: false, text: msg });
      showToast(msg, 'error');
    } finally {
      setRefreshingCache(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Quick Actions */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-3 rounded-[20px] border border-[#26233b] bg-[#14131c] p-6">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#c084fc]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#f2f0fa]">Developer Telegram Alert</h2>
          </div>
          <p className="text-xs text-[#a9a5c4]">
            Send a test alert to your linked Developer bot chat to verify delivery.{' '}
            <Link
              href="/profile?tab=settings"
              className="font-semibold text-[#c084fc] underline underline-offset-2 hover:text-[#e9d5ff]"
            >
              Manage alert toggles →
            </Link>
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={testingTg}
              onClick={() => void handleSendTestTelegram()}
              className="inline-flex h-10 items-center gap-2 rounded-[12px] bg-[linear-gradient(135deg,#a855f7,#7c3aed)] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {testingTg && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{testingTg ? 'Sending…' : 'Send test Telegram alert'}</span>
            </button>
            {tgResult && (
              <span
                role="status"
                className={cn(
                  'text-xs font-medium',
                  tgResult.ok ? 'text-[#34d399]' : 'text-[#fca5a5]',
                )}
              >
                {tgResult.text}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-3 rounded-[20px] border border-[#26233b] bg-[#14131c] p-6">
          <div className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-[#c084fc]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#f2f0fa]">Studios &amp; Creators Cache</h2>
          </div>
          <p className="text-xs text-[#a9a5c4]">
            Fetch a fresh studio and creator directory from AniList. Keeps the old list if AniList fails.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={refreshingCache}
              onClick={() => void handleRefreshCache()}
              className="inline-flex h-10 items-center gap-2 rounded-[12px] border border-[#3a2a63] bg-[#1a1826] px-4 text-xs font-semibold text-[#f2f0fa] transition-colors hover:border-[#a855f7] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {refreshingCache && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>{refreshingCache ? 'Refreshing…' : 'Refresh cache'}</span>
            </button>
            {cacheResult && (
              <span
                role="status"
                className={cn(
                  'text-xs font-medium',
                  cacheResult.ok ? 'text-[#34d399]' : 'text-[#fca5a5]',
                )}
              >
                {cacheResult.text}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Alert Job Runs */}
      <section className="space-y-3 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
        <h2 className="text-base font-bold text-[#f2f0fa]">Alert Jobs (Last Run)</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {initialData.jobs.map((job) => {
            const tone =
              job.status === 'success'
                ? 'border-[#34d399]/35 bg-[#34d399]/10 text-[#34d399]'
                : job.status === 'failed'
                  ? 'border-[#f87171]/35 bg-[#f87171]/10 text-[#fca5a5]'
                  : 'border-[#26233b] bg-[#0b0a10] text-[#a9a5c4]';

            return (
              <div
                key={job.job}
                className="space-y-2 rounded-2xl border border-[#26233b] bg-[#0d0c14] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#f2f0fa] uppercase">
                    {job.job}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                        job.overdue
                          ? 'border-[#fbbf24]/35 bg-[#fbbf24]/10 text-[#fbbf24]'
                          : 'border-[#34d399]/35 bg-[#34d399]/10 text-[#34d399]',
                      )}
                    >
                      {job.overdue ? 'overdue' : 'on-time'}
                    </span>
                    <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-semibold', tone)}>
                      {job.status}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-[#a9a5c4] tabular-nums">
                  {formatTimestamp(job.finishedAt || job.startedAt)}
                </p>
                <p className="font-mono text-[11px] text-[#c4b5fd]">
                  sent={job.alertsSent} · failed={job.alertsFailed}
                </p>
                {job.errorMessage && (
                  <p className="line-clamp-2 text-[11px] text-[#fca5a5]">{job.errorMessage}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Alert Delivery Timing */}
      <section className="space-y-3 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#c084fc]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#f2f0fa]">On-Time Delivery (Latest 10 Sent)</h2>
          </div>
          <span className="font-mono text-[11px] text-[#a9a5c4]">
            {initialData.recentDeliveries.length} shown
          </span>
        </div>

        {initialData.recentDeliveries.length === 0 ? (
          <p className="py-4 text-xs text-[#a9a5c4]">No sent alerts recorded yet.</p>
        ) : (
          <div className="divide-y divide-[#26233b]">
            {initialData.recentDeliveries.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <span className="font-mono font-semibold text-[#c4b5fd]">{d.type}</span>
                <div className="flex items-center gap-3 text-[11px] text-[#a9a5c4] tabular-nums">
                  <span>{formatTimestamp(d.sentAt)}</span>
                  <span className="rounded-full border border-[#26233b] bg-[#0b0a10] px-2 py-0.5 font-mono text-[#34d399]">
                    +{d.latencySec}s
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Errors */}
      <section className="space-y-3 rounded-[20px] border border-[#26233b] bg-[#14131c] p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#fca5a5]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#f2f0fa]">Recent Errors (Latest 20)</h2>
          </div>
          <span className="font-mono text-[11px] text-[#a9a5c4]">
            {initialData.errors.length} shown
          </span>
        </div>

        {initialData.errors.length === 0 ? (
          <p className="py-4 text-xs text-[#a9a5c4]">No recent errors recorded.</p>
        ) : (
          <div className="divide-y divide-[#26233b]">
            {initialData.errors.map((err) => (
              <div key={err.id} className="space-y-1 py-3 first:pt-1 last:pb-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#c4b5fd]">
                    {err.source}
                    {err.job ? ` · ${err.job}` : ''}
                  </span>
                  <span className="text-[11px] text-[#a9a5c4] tabular-nums">
                    {formatTimestamp(err.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-[#f2f0fa]">{err.message}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
