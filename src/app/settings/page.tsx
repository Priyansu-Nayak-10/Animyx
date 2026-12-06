import Link from 'next/link';
import { SettingsClient } from '@/components/settings/SettingsClient';
import { getSettingsInitialDataAction } from '@/lib/actions/settings';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const res = await getSettingsInitialDataAction();

  if (res.error || !res.data) {
    return (
      <div className="mx-auto max-w-[760px] py-8">
        <div className="rounded-2xl border border-border bg-surface p-6 text-center">
          <h1 className="font-heading text-xl font-bold text-text">Settings</h1>
          <p className="mt-2 text-sm text-muted">
            {res.error || 'Please sign in to manage your account settings.'}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              href="/login"
              className="accent-gradient inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95"
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <SettingsClient initialData={res.data} />;
}
