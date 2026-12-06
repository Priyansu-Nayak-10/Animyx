'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, ExternalLink, Flag, Rocket, Send, Sparkles, Trash2, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useToast } from '@/components/ui/Toast';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import {
  clearReadAlertsAction,
  createTelegramLinkAction,
  deleteAlertAction,
  disconnectTelegramAction,
  markAlertReadAction,
  markAllAlertsReadAction,
  sendTelegramTestAction,
  simulateSampleAlertDevAction,
  toggleTelegramSendAction,
} from '@/lib/actions';
import { cn } from '@/lib/utils';

interface AlertRow {
  id: number;
  type: 'new_release' | 'next_season' | 'finished_airing';
  anilist_id: number;
  title: string | null;
  image_url: string | null;
  message: string;
  read: boolean;
  created_at: string;
}

interface TelegramLinkRow {
  chat_id: string | null;
  linked_at: string | null;
  send_enabled: boolean;
}

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function alertTypeMeta(type: AlertRow['type']) {
  if (type === 'new_release') {
    return {
      label: 'New release',
      icon: Rocket,
      chipClass: 'border-[#60A5FA]/35 bg-[#60A5FA]/15 text-[#60A5FA]',
    };
  }
  if (type === 'next_season') {
    return {
      label: 'Next season',
      icon: Sparkles,
      chipClass: 'border-[#A78BFA]/35 bg-[#7C3AED]/20 text-[#A78BFA]',
    };
  }
  return {
    label: 'Finished airing',
    icon: Flag,
    chipClass: 'border-[#4ADE80]/35 bg-[#4ADE80]/15 text-[#4ADE80]',
  };
}

export default function AlertsPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { user, setUnreadAlertsCount } = useLibrary();
  const { showToast } = useToast();

  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'all' | AlertRow['type']>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [confirmClearRead, setConfirmClearRead] = useState(false);

  const [tgLink, setTgLink] = useState<TelegramLinkRow | null>(null);
  const [deepLink, setDeepLink] = useState<string | null>(null);
  const [tgBusy, setTgBusy] = useState(false);

  const loadAlertsAndTg = useCallback(async () => {
    if (!user) return;
    const [alertsRes, tgRes] = await Promise.all([
      supabase.from('alerts').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100),
      supabase.from('telegram_links').select('chat_id, linked_at, send_enabled').eq('user_id', user.id).maybeSingle(),
    ]);

    if (!alertsRes.error && alertsRes.data) {
      const rows = alertsRes.data as AlertRow[];
      setAlerts(rows);
      setUnreadAlertsCount(rows.filter((r) => !r.read).length);
    }
    if (!tgRes.error) {
      setTgLink((tgRes.data as TelegramLinkRow | null) ?? null);
    }
    setLoading(false);
  }, [user, supabase, setUnreadAlertsCount]);

  useEffect(() => {
    void loadAlertsAndTg();
  }, [loadAlertsAndTg]);

  // Poll telegram_links while waiting for user to tap /start in Telegram
  useEffect(() => {
    if (!deepLink || !user || tgLink?.chat_id) return;
    const id = window.setInterval(async () => {
      const { data } = await supabase
        .from('telegram_links')
        .select('chat_id, linked_at, send_enabled')
        .eq('user_id', user.id)
        .maybeSingle();
      if (data?.chat_id) {
        setTgLink(data as TelegramLinkRow);
        setDeepLink(null);
        showToast('Telegram connected!', 'success');
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [deepLink, user, tgLink?.chat_id, supabase, showToast]);

  const handleOpenAlert = async (alert: AlertRow) => {
    if (!alert.read) {
      setAlerts((prev) => prev.map((a) => (a.id === alert.id ? { ...a, read: true } : a)));
      setUnreadAlertsCount((c) => Math.max(0, c - 1));
      void markAlertReadAction(alert.id);
    }
    router.push(`/anime/${alert.anilist_id}`);
  };

  const handleMarkAllRead = async () => {
    const prev = alerts;
    setAlerts((cur) => cur.map((a) => ({ ...a, read: true })));
    setUnreadAlertsCount(0);
    const res = await markAllAlertsReadAction();
    if (res.error) {
      setAlerts(prev);
      setUnreadAlertsCount(prev.filter((a) => !a.read).length);
      showToast(res.error, 'error');
    } else {
      showToast('All alerts marked read', 'success');
    }
  };

  const handleDeleteOne = async (alertId: number) => {
    const prev = alerts;
    const target = prev.find((a) => a.id === alertId);
    setAlerts((cur) => cur.filter((a) => a.id !== alertId));
    if (target && !target.read) setUnreadAlertsCount((c) => Math.max(0, c - 1));

    const res = await deleteAlertAction(alertId);
    if (res.error) {
      setAlerts(prev);
      setUnreadAlertsCount(prev.filter((a) => !a.read).length);
      showToast(res.error, 'error');
    }
  };

  const handleClearRead = async () => {
    const prev = alerts;
    setAlerts((cur) => cur.filter((a) => !a.read));
    setConfirmClearRead(false);
    const res = await clearReadAlertsAction();
    if (res.error) {
      setAlerts(prev);
      showToast(res.error, 'error');
    } else {
      showToast('Cleared read alerts', 'info');
    }
  };

  const handleConnectTelegram = async () => {
    setTgBusy(true);
    const res = await createTelegramLinkAction();
    setTgBusy(false);
    if (res.error || !res.deepLink) {
      showToast(res.error || 'Could not generate Telegram link', 'error');
      return;
    }
    setDeepLink(res.deepLink);
  };

  const handleToggleSend = async (next: boolean) => {
    const prev = tgLink;
    if (prev) setTgLink({ ...prev, send_enabled: next });
    const res = await toggleTelegramSendAction(next);
    if (res.error) {
      setTgLink(prev);
      showToast(res.error, 'error');
    } else {
      showToast(next ? 'Telegram alerts enabled' : 'Telegram alerts paused', 'success');
    }
  };

  const handleDisconnect = async () => {
    setTgBusy(true);
    const res = await disconnectTelegramAction();
    setTgBusy(false);
    if (res.error) {
      showToast(res.error, 'error');
    } else {
      setTgLink(null);
      setDeepLink(null);
      showToast('Telegram disconnected', 'info');
    }
  };

  const handleTestMessage = async () => {
    setTgBusy(true);
    const res = await sendTelegramTestAction();
    setTgBusy(false);
    if (res.error) showToast(res.error, 'error');
    else showToast('Test message sent to Telegram!', 'success');
  };

  const filtered = alerts.filter((a) => {
    if (typeFilter !== 'all' && a.type !== typeFilter) return false;
    if (unreadOnly && a.read) return false;
    return true;
  });

  if (loading) return <AnimeRowSkeleton count={6} />;

  const isLinked = Boolean(tgLink?.chat_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#F2F2F7]">Alerts</h1>
          <p className="text-sm text-[#9A9AB0]">Release, sequel, and completion alerts for your tracked anime.</p>
        </div>

        {process.env.NODE_ENV !== 'production' && (
          <button
            type="button"
            onClick={async () => {
              const res = await simulateSampleAlertDevAction();
              if (res.error) showToast(res.error, 'error');
              else if (res.data) {
                setAlerts((prev) => [res.data as AlertRow, ...prev]);
                setUnreadAlertsCount((c) => c + 1);
                showToast('Simulated sample alert', 'success');
              }
            }}
            className="min-h-11 rounded-xl border border-[#2A2A38] bg-[#1C1C27] px-3.5 text-xs font-medium text-[#A78BFA] cursor-pointer"
          >
            + Simulate Dev Alert
          </button>
        )}
      </div>

      {/* Telegram Card */}
      <section className="rounded-2xl border border-[#2A2A38] bg-[#14141C] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1C1C27] text-[#A78BFA]">
              <Send className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-heading text-base font-semibold text-[#F2F2F7]">Telegram Alerts</h2>
              <p className="text-xs text-[#9A9AB0]">
                {isLinked
                  ? `Connected${tgLink?.linked_at ? ` • ${relativeTime(tgLink.linked_at)}` : ''}`
                  : 'Get instant messages in Telegram when your tracked anime update.'}
              </p>
            </div>
          </div>

          {!isLinked ? (
            <div className="flex flex-wrap items-center gap-2">
              {deepLink ? (
                <a
                  href={deepLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="accent-gradient inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-xs font-semibold text-white"
                >
                  <span>Open Telegram</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled={tgBusy}
                  onClick={handleConnectTelegram}
                  className="accent-gradient min-h-11 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer"
                >
                  {tgBusy ? 'Generating...' : 'Connect Telegram'}
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs text-[#F2F2F7]">
                <input
                  type="checkbox"
                  checked={Boolean(tgLink?.send_enabled)}
                  onChange={(e) => void handleToggleSend(e.target.checked)}
                  className="h-4 w-4 accent-[#7C3AED]"
                />
                Send alerts to Telegram
              </label>
              <button
                type="button"
                disabled={tgBusy}
                onClick={handleTestMessage}
                className="min-h-11 rounded-xl border border-[#2A2A38] bg-[#1C1C27] px-3.5 text-xs font-medium text-[#F2F2F7] cursor-pointer"
              >
                Send test message
              </button>
              <button
                type="button"
                disabled={tgBusy}
                onClick={handleDisconnect}
                className="min-h-11 rounded-xl border border-[#F87171]/35 bg-[#F87171]/10 px-3.5 text-xs font-medium text-[#F87171] cursor-pointer"
              >
                Disconnect
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Filters & Bulk Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'new_release', 'next_season', 'finished_airing'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={cn(
                'min-h-11 rounded-xl border px-3.5 text-xs font-medium transition-colors cursor-pointer',
                typeFilter === t
                  ? 'accent-gradient border-transparent text-white'
                  : 'border-[#2A2A38] bg-[#14141C] text-[#9A9AB0] hover:text-[#F2F2F7]',
              )}
            >
              {t === 'all' ? 'All' : alertTypeMeta(t).label}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={unreadOnly}
            onClick={() => setUnreadOnly((v) => !v)}
            className={cn(
              'min-h-11 rounded-xl border px-3.5 text-xs font-medium cursor-pointer',
              unreadOnly
                ? 'border-[#A78BFA]/60 bg-[#7C3AED]/15 text-[#A78BFA]'
                : 'border-[#2A2A38] bg-[#14141C] text-[#9A9AB0]',
            )}
          >
            Unread only
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#2A2A38] bg-[#1C1C27] px-3.5 text-xs font-medium text-[#F2F2F7] cursor-pointer"
          >
            <CheckCheck className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
            Mark all read
          </button>
          {alerts.some((a) => a.read) && (
            <button
              type="button"
              onClick={() => setConfirmClearRead(true)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#2A2A38] bg-[#1C1C27] px-3.5 text-xs font-medium text-[#F87171] cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Clear read
            </button>
          )}
        </div>
      </div>

      {/* Inbox List */}
      {filtered.length === 0 ? (
        <div className="flex min-h-[38vh] flex-col items-center justify-center rounded-2xl border border-dashed border-[#2A2A38] bg-[#14141C] p-8 text-center">
          <Bell className="mb-3 h-8 w-8 text-[#9A9AB0]" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-[#F2F2F7]">No alerts yet</h2>
          <p className="mt-1 max-w-md text-sm text-[#9A9AB0]">
            Alerts trigger when wishlisted anime start airing, announce a sequel, or finish airing.
          </p>
          <Link
            href="/wishlist"
            className="accent-gradient mt-4 inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-semibold text-white"
          >
            Manage Wishlist
          </Link>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((alert) => {
            const meta = alertTypeMeta(alert.type);
            const Icon = meta.icon;
            return (
              <div
                key={alert.id}
                className={cn(
                  'flex items-center gap-3.5 rounded-2xl border p-3.5 transition-colors',
                  alert.read
                    ? 'border-[#2A2A38] bg-[#14141C]'
                    : 'border-[#A78BFA]/45 bg-[#1C1C27]',
                )}
              >
                <button
                  type="button"
                  onClick={() => void handleOpenAlert(alert)}
                  className="flex min-w-0 flex-1 items-center gap-3.5 text-left cursor-pointer"
                >
                  <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-xl bg-[#0B0B10]">
                    {alert.image_url && (
                      <Image src={alert.image_url} alt="" fill sizes="48px" className="object-cover" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {!alert.read && (
                        <span className="h-2 w-2 rounded-full bg-[#E879F9]" aria-label="Unread" />
                      )}
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.chipClass}`}>
                        <Icon className="h-3 w-3" aria-hidden="true" />
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-[#9A9AB0]">{relativeTime(alert.created_at)}</span>
                    </div>
                    <p className="text-sm font-medium text-[#F2F2F7]">{alert.message}</p>
                  </div>
                </button>

                <button
                  type="button"
                  aria-label="Delete alert"
                  onClick={() => void handleDeleteOne(alert.id)}
                  className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#2A2A38] bg-[#14141C] text-[#9A9AB0] hover:text-[#F87171] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {confirmClearRead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm clear read alerts"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#2A2A38] bg-[#1C1C27] p-6 shadow-2xl">
            <div className="mb-3 flex items-start justify-between">
              <h2 className="font-heading text-lg font-semibold text-[#F2F2F7]">Clear read alerts?</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setConfirmClearRead(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#9A9AB0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-[#9A9AB0]">This will permanently delete all read alerts from your inbox.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearRead(false)}
                className="min-h-11 rounded-xl border border-[#2A2A38] bg-[#14141C] px-4 text-sm text-[#9A9AB0] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleClearRead()}
                className="min-h-11 rounded-xl bg-[#F87171] px-4 text-sm font-semibold text-[#0B0B10] cursor-pointer"
              >
                Clear Read
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
