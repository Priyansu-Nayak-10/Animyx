import { Suspense } from 'react';
import { User } from 'lucide-react';
import { getAdminDashboardAction } from '@/lib/actions/admin';
import { getProfileDashboardAction } from '@/lib/actions/profile';
import { getSettingsInitialDataAction } from '@/lib/actions/settings';
import { ProfileClient } from '@/components/profile/ProfileClient';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionError } from '@/components/ui/SectionError';
import ProfileLoading from './loading';

async function ProfileContent() {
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
      <SectionError
        title="Profile"
        message={res.error || 'Could not load profile right now.'}
      />
    );
  }

  const adminRes = res.data.isAdmin ? await getAdminDashboardAction() : null;

  return (
    <ProfileClient
      initialData={res.data}
      initialAdminData={adminRes?.data ?? null}
      initialSettings={
        settingsRes.data ?? {
          email: res.data.email ?? '',
          username: res.data.username ?? '',
          timezone: null,
          avatarUrl: res.data.avatarUrl,
          notifications: {
            notify_new_episode: true,
            notify_sequel: true,
            notify_dub: true,
          },
          lastImportResult: null,
          telegram: null,
        }
      }
    />
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfileLoading />}>
      <ProfileContent />
    </Suspense>
  );
}
