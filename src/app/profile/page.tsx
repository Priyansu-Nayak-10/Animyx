import { User } from 'lucide-react';
import { getProfileDashboardAction } from '@/lib/actions/profile';
import { ProfileClient } from '@/components/profile/ProfileClient';
import { EmptyState } from '@/components/ui/EmptyState';

export default async function ProfilePage() {
  const res = await getProfileDashboardAction();

  if (res.error === 'Not authenticated') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Profile</h1>
          <p className="text-sm text-muted">Your anime stats, persona, and watch history.</p>
        </div>
        <EmptyState
          icon={User}
          title="Sign in to view your profile"
          message="See your watch time, XP level, top genres, and personalized recommendations."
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

  return <ProfileClient initialData={res.data} />;
}
