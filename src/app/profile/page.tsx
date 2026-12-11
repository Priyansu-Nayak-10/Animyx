import { User } from 'lucide-react';
import { getProfileDashboardAction } from '@/lib/actions/profile';
import { getSettingsInitialDataAction } from '@/lib/actions/settings';
import { ProfileClient } from '@/components/profile/ProfileClient';
import { EmptyState } from '@/components/ui/EmptyState';

export default async function ProfilePage() {
  const [res, settingsRes] = await Promise.all([
    getProfileDashboardAction(),
    getSettingsInitialDataAction(),
  ]);

  if (res.error === 'Not authenticated') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text sm:text-3xl">Profile</h1>
          <p className="text-sm text-muted">Your anime stats, insights, and account settings.</p>
        </div>
        <EmptyState
          icon={User}
          title="Sign in to view your profile"
          message="See your library stats, insights, and account settings."
          actionLabel="Sign in"
          actionHref="/login?next=/profile"
          secondaryActionLabel="Create account"
          secondaryActionHref="/signup"
        />
      </div>
    );
  }

  if (res.error || !res.data) {
    return (
      <div className="rounded-2xl border border-status-dropped/35 bg-surface p-8 text-center">
        <h1 className="font-heading text-lg font-semibold text-text">Could not load profile</h1>
        <p className="mt-1 text-sm text-muted">{res.error || 'Please try again shortly.'}</p>
      </div>
    );
  }

  return (
    <ProfileClient
      initialData={res.data}
      initialSettings={
        settingsRes.data ?? {
          email: res.data.email ?? '',
          username: res.data.username ?? '',
          timezone: null,
          avatarUrl: res.data.avatarUrl,
          notifications: {
            notify_new_episode: true,
            notify_sequel: true,
            notify_weekly_summary: true,
          },
          lastImportResult: null,
          telegram: null,
        }
      }
    />
  );
}
