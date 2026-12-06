'use client';

import { useEffect, useState } from 'react';
import { Bell, ExternalLink, Send, Trash2 } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useToast } from '@/components/ui/Toast';
import { createClient } from '@/lib/supabase/client';
import {
  createTelegramLinkAction,
  disconnectTelegramAction,
  sendTelegramTestAction,
  toggleTelegramSendAction,
} from '@/lib/actions/alerts';

export interface TelegramLinkState {
  chat_id: string | null;
  linked_at: string | null;
  send_enabled: boolean;
}

interface TelegramCardProps {
  initialTelegram: TelegramLinkState | null;
}

export function TelegramCard({ initialTelegram }: TelegramCardProps) {
  const { user } = useLibrary();
  const { showToast } = useToast();
  const [supabase] = useState(() => createClient());

  const [tgLink, setTgLink] = useState<TelegramLinkState | null>(initialTelegram);
  const [deepLink, setDeepLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTgLink(initialTelegram);
  }, [initialTelegram]);

  // Poll telegram_links while awaiting bot /start completion
  useEffect(() => {
    if (!deepLink || !user || tgLink?.chat_id) return;
    const interval = setInterval(async () => {
      const { data } = await supabase
        .from('telegram_links')
        .select('chat_id, linked_at, send_enabled')
        .eq('user_id', user.id)
        .maybeSingle();
      if (data?.chat_id) {
        setTgLink(data as TelegramLinkState);
        setDeepLink(null);
        showToast('Telegram connected!', 'success');
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [deepLink, user, tgLink?.chat_id, supabase, showToast]);

  const handleConnect = async () => {
    setBusy(true);
    const res = await createTelegramLinkAction();
    setBusy(false);
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    if (res.deepLink) {
      setDeepLink(res.deepLink);
      window.open(res.deepLink, '_blank', 'noopener,noreferrer');
    }
  };

  const handleToggleSend = async () => {
    if (!tgLink) return;
    const next = !tgLink.send_enabled;
    setTgLink({ ...tgLink, send_enabled: next });
    const res = await toggleTelegramSendAction(next);
    if (res.error) {
      setTgLink({ ...tgLink, send_enabled: !next });
      showToast(res.error, 'error');
    } else {
      showToast(next ? 'Telegram alerts enabled' : 'Telegram alerts paused', 'success');
    }
  };

  const handleTest = async () => {
    setBusy(true);
    const res = await sendTelegramTestAction();
    setBusy(false);
    if (res.error) {
      showToast(res.error, 'error');
    } else {
      showToast('Test message sent to Telegram!', 'success');
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    const res = await disconnectTelegramAction();
    setBusy(false);
    if (res.error) {
      showToast(res.error, 'error');
    } else {
      setTgLink(null);
      setDeepLink(null);
      showToast('Telegram disconnected', 'info');
    }
  };

  const isConnected = Boolean(tgLink?.chat_id);

  return (
    <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-semibold text-text">Notifications</h2>
          <p className="mt-1 text-sm text-muted">
            Receive new episode, sequel, and airing alerts via Telegram.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
            isConnected
              ? 'border-status-completed/30 bg-status-completed/10 text-status-completed'
              : 'border-border bg-elevated text-muted'
          }`}
        >
          <Bell className="h-3.5 w-3.5" />
          {isConnected ? 'Connected' : 'Not connected'}
        </span>
      </div>

      {isConnected ? (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-elevated/60 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-text">Send Telegram alerts</p>
              <p className="text-xs text-muted">
                {tgLink?.linked_at
                  ? `Linked ${new Date(tgLink.linked_at).toLocaleDateString()}`
                  : 'Bot linked to your account'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={tgLink?.send_enabled ?? true}
              onClick={handleToggleSend}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                tgLink?.send_enabled
                  ? 'border-accent/60 accent-gradient'
                  : 'border-border bg-bg'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  tgLink?.send_enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleTest}
              disabled={busy}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-elevated px-4 py-2 text-sm font-medium text-text transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Send test message
            </button>
            <button
              type="button"
              onClick={handleDisconnect}
              disabled={busy}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-status-dropped/30 bg-status-dropped/10 px-4 py-2 text-sm font-medium text-status-dropped transition-colors hover:bg-status-dropped/20 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Disconnect
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleConnect}
              disabled={busy}
              className="accent-gradient inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50"
            >
              <ExternalLink className="h-4 w-4" />
              {busy ? 'Generating link...' : 'Connect Telegram'}
            </button>

            {deepLink && (
              <a
                href={deepLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-accent/40 bg-elevated px-4 py-2 text-sm font-medium text-accent transition-colors hover:bg-elevated/80"
              >
                <ExternalLink className="h-4 w-4" />
                Open Telegram Bot
              </a>
            )}
          </div>
          {deepLink && (
            <p className="text-xs text-muted">
              Press Start in Telegram to finish linking. This page will update automatically.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
