import { getProfileDashboardAction } from '@/lib/actions/profile';
import { ProfileClient } from '@/components/profile/ProfileClient';

export default async function ProfilePage() {
  const res = await getProfileDashboardAction();

  if (res.error || !res.data) {
    return (
      <div className="rounded-2xl border border-status-dropped/35 bg-surface p-8 text-center">
        <h1 className="font-heading text-lg font-semibold text-text">Could not load profile</h1>
        <p className="mt-1 text-sm text-muted">{res.error || 'Please try again shortly.'}</p>
      </div>
    );
  }

  return <ProfileClient initialData={res.data} />;
}
