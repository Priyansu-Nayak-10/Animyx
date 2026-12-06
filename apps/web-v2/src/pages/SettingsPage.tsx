import { useState } from 'react';
import { Bell, Send, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Switch, useToast } from '../components/ui';
import { useAuth } from '../features/auth/AuthContext';
import { useUserAccount } from '../hooks/useUserAccount';
import { supabase } from '../lib/supabase';
import { useQueryClient } from '@tanstack/react-query';

const EVENT_LABELS: Array<{ key: keyof NonNullable<ReturnType<typeof useUserAccount>['notifPrefs']>['events']; label: string }> = [
  { key: 'new_episode', label: 'New episode drops (Watching)' },
  { key: 'premiere', label: 'Premiere alerts (Plan to Watch)' },
  { key: 'sequel_announced', label: 'Sequel / next season announced' },
  { key: 'sequel_airing', label: 'Sequel starts airing' },
  { key: 'finished_airing', label: 'Finished airing (move to Completed prompt)' },
  { key: 'dub_available', label: 'Dub available' },
  { key: 'schedule_delay', label: 'Airing delays & schedule changes' },
  { key: 'weekly_digest', label: 'Optional weekly digest' },
];

export function SettingsPage() {
  const { session, user } = useAuth();
  const { settings, notifPrefs, telegram, updateSettings, updateNotifPrefs } = useUserAccount();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [connectingTg, setConnectingTg] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  const channels = notifPrefs?.channels ?? { in_app: true, web_push: false, telegram: false };
  const events = notifPrefs?.events ?? {
    new_episode: true,
    premiere: true,
    sequel_announced: true,
    sequel_airing: true,
    finished_airing: true,
    dub_available: true,
    schedule_delay: true,
    weekly_digest: false,
  };

  const handleConnectTelegram = async () => {
    if (!session?.access_token) return;
    setConnectingTg(true);
    try {
      const res = await fetch('/api/telegram/link', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) throw new Error(body.error || 'Could not generate Telegram link');
      window.open(body.url, '_blank', 'noopener,noreferrer');
      showToast('Telegram link opened — press Start in Telegram!', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Telegram link failed', 'error');
    } finally {
      setConnectingTg(false);
    }
  };

  const handleToggleWebPush = async (enabled: boolean) => {
    if (!session?.access_token) return;
    setPushBusy(true);
    try {
      if (enabled) {
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
          throw new Error('Web Push is not supported in this browser.');
        }
        const vapidKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;
        if (!vapidKey) throw new Error('VITE_VAPID_PUBLIC_KEY is not configured.');

        const permission = await Notification.requestPermission();
        if (permission !== 'granted') throw new Error('Notification permission denied.');

        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: vapidKey,
        });

        const res = await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ subscription: sub.toJSON() }),
        });
        if (!res.ok) throw new Error('Failed to save push subscription.');
      } else {
        await fetch('/api/push/subscribe', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
      }

      updateNotifPrefs.mutate({ channels: { ...channels, web_push: enabled } });
      showToast(enabled ? 'Web Push enabled' : 'Web Push disabled', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Web Push error', 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const handleClearLibrary = async () => {
    if (!user?.id) return;
    if (!window.confirm('Delete your entire anime library? This cannot be undone.')) return;
    const { error } = await supabase.from('followed_anime').delete().eq('user_id', user.id);
    if (error) {
      showToast('Failed to clear library', 'error');
      return;
    }
    void queryClient.invalidateQueries({ queryKey: ['followed_anime', user.id] });
    showToast('Library cleared', 'info');
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-xs text-[var(--text-secondary)]">Playback, bandwidth, Telegram, and notification preferences.</p>
      </div>

      {/* App Preferences */}
      <Card className="space-y-4">
        <h2 className="text-base font-bold">Preferences</h2>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Default Title Language</p>
            <p className="text-xs text-[var(--text-muted)]">Preferred title format across search and cards.</p>
          </div>
          <select
            aria-label="Default title language"
            value={settings?.title_lang || 'english'}
            onChange={(e) =>
              updateSettings.mutate({ title_lang: e.target.value as 'english' | 'romaji' | 'japanese' })
            }
            className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-white"
          >
            <option value="english">English</option>
            <option value="romaji">Romaji</option>
            <option value="japanese">Japanese</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
          <div>
            <p className="text-sm font-medium">Default Add Status</p>
            <p className="text-xs text-[var(--text-muted)]">Initial status when quick-adding from Discover.</p>
          </div>
          <select
            aria-label="Default add status"
            value={settings?.default_status || 'plan'}
            onChange={(e) => updateSettings.mutate({ default_status: e.target.value as 'plan' | 'watching' })}
            className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-white"
          >
            <option value="plan">Plan to Watch</option>
            <option value="watching">Watching</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
          <div>
            <p className="text-sm font-medium">Autoplay Videos</p>
            <p className="text-xs text-[var(--text-muted)]">Auto-load and play muted trailers on Anime Detail pages.</p>
          </div>
          <Switch
            checked={Boolean(settings?.autoplay)}
            onCheckedChange={(v) => updateSettings.mutate({ autoplay: v })}
          />
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
          <div>
            <p className="text-sm font-medium">Data Saver Mode</p>
            <p className="text-xs text-[var(--text-muted)]">Use smaller poster thumbnails and defer trailer embeds.</p>
          </div>
          <Switch
            checked={Boolean(settings?.data_saver)}
            onCheckedChange={(v) => updateSettings.mutate({ data_saver: v })}
          />
        </div>
      </Card>

      {/* Telegram & Notification Channels */}
      <Card className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[var(--brand-accent)]" />
            <h2 className="text-base font-bold">Notification Channels &amp; Telegram</h2>
          </div>
          {telegram?.is_active ? (
            <Badge tone="watching">Connected {telegram.username ? `@${telegram.username}` : ''}</Badge>
          ) : (
            <Button size="sm" leftIcon={<Send className="h-3.5 w-3.5" />} loading={connectingTg} onClick={handleConnectTelegram}>
              Connect Telegram
            </Button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] p-3">
            <span className="text-xs font-medium">In-App Realtime</span>
            <Switch
              checked={channels.in_app}
              onCheckedChange={(v) => updateNotifPrefs.mutate({ channels: { ...channels, in_app: v } })}
            />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] p-3">
            <span className="text-xs font-medium">Web Push</span>
            <Switch
              checked={channels.web_push}
              disabled={pushBusy}
              onCheckedChange={handleToggleWebPush}
            />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] p-3">
            <span className="text-xs font-medium">Telegram</span>
            <Switch
              checked={channels.telegram}
              disabled={!telegram?.is_active}
              onCheckedChange={(v) => updateNotifPrefs.mutate({ channels: { ...channels, telegram: v } })}
            />
          </div>
        </div>

        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          <p className="text-xs font-semibold text-[var(--text-secondary)] uppercase">Alert Types</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {EVENT_LABELS.map((ev) => (
              <div key={ev.key} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3 py-2">
                <span className="text-xs">{ev.label}</span>
                <Switch
                  checked={events[ev.key]}
                  onCheckedChange={(v) => updateNotifPrefs.mutate({ events: { ...events, [ev.key]: v } })}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Quiet Hours</p>
              <p className="text-xs text-[var(--text-muted)]">Silence Telegram &amp; Web Push alerts during sleep hours.</p>
            </div>
            <Switch
              checked={Boolean(notifPrefs?.quiet_hours_enabled)}
              onCheckedChange={(v) =>
                updateNotifPrefs.mutate({
                  quiet_hours_enabled: v,
                  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
                })
              }
            />
          </div>
          {notifPrefs?.quiet_hours_enabled && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-2">
                Start
                <input
                  type="time"
                  value={notifPrefs.quiet_start}
                  onChange={(e) => updateNotifPrefs.mutate({ quiet_start: e.target.value })}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-white"
                />
              </label>
              <label className="flex items-center gap-2">
                End
                <input
                  type="time"
                  value={notifPrefs.quiet_end}
                  onChange={(e) => updateNotifPrefs.mutate({ quiet_end: e.target.value })}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-white"
                />
              </label>
              <span className="text-[var(--text-muted)]">Timezone: {notifPrefs.timezone}</span>
            </div>
          )}
        </div>
      </Card>

      {/* Danger Zone */}
      <Card className="border-red-500/30 space-y-3">
        <h2 className="text-base font-bold text-red-400">Danger Zone</h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--text-secondary)]">Permanently delete all anime in your library.</p>
          <Button size="sm" variant="danger" leftIcon={<Trash2 className="h-3.5 w-3.5" />} onClick={handleClearLibrary}>
            Clear Library
          </Button>
        </div>
      </Card>
    </div>
  );
}
