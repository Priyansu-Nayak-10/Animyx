import { Settings } from 'lucide-react';
import { SettingsClient } from '@/components/settings/SettingsClient';
import { getSettingsInitialDataAction } from '@/lib/actions/settings';
import { EmptyState } from '@/components/ui/EmptyState';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const res = await getSettingsInitialDataAction();

  if (res.error || !res.data) {
    return (
      <div className="mx-auto max-w-[760px] space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Settings</h1>
          <p className="text-sm text-muted">Manage your account, timezone, Telegram link, and exports.</p>
        </div>
        <EmptyState
          icon={Settings}
          title="Sign in to manage settings"
          message="Connect Telegram, set your timezone, import from MyAnimeList, or export your data."
          actionLabel="Sign in"
          actionHref="/login?next=/settings"
          secondaryActionLabel="Create account"
          secondaryActionHref="/signup"
        />
      </div>
    );
  }

  return <SettingsClient initialData={res.data} />;
}
