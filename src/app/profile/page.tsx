import { Suspense } from 'react';
import { User } from 'lucide-react';
import { getAdminDashboardAction } from '@/lib/actions/admin';
import { getProfileDashboardAction } from '@/lib/actions/profile';
import { getSettingsInitialDataAction } from '@/lib/actions/settings';
import { ProfileClient } from '@/components/profile/ProfileClient';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionError } from '@/components/ui/SectionError';
import ProfileLoading from './loading';

async function ProfileContent({ rawTab }: { rawTab?: string }) {
  const [res, settingsRes, adminRes] = await Promise.all([
    getProfileDashboardAction(),
    rawTab === 'settings' ? getSettingsInitialDataAction() : Promise.resolve(null),
    rawTab === 'admin' ? getAdminDashboardAction() : Promise.resolve(null),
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

  return (
    <ProfileClient
      initialData={res.data}
      initialAdminData={res.data.isAdmin ? (adminRes?.data ?? null) : null}
      initialSettings={settingsRes?.data ?? null}
    />
  );
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawTab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;

  return (
    <Suspense fallback={<ProfileLoading />}>
      <ProfileContent rawTab={rawTab} />
    </Suspense>
  );
}
