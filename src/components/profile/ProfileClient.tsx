'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogOut } from 'lucide-react';
import type { ProfileStatsData } from '@/lib/actions/profile';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { SettingsClient, type SettingsInitialData } from '@/components/settings/SettingsClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { ProfileHero } from './ProfileHero';
import { ProfileTabs, type ProfileTabKey } from './ProfileTabs';
import { OverviewTab } from './OverviewTab';
import { InsightsTab } from './InsightsTab';
import { EditProfileModal } from './EditProfileModal';

function ProfileContent({
  initialData,
  initialSettings,
}: {
  initialData: ProfileStatsData;
  initialSettings: SettingsInitialData;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, signOut } = useLibrary();
  const [signingOut, setSigningOut] = useState(false);

  const rawTab = searchParams.get('tab');
  const activeTab: ProfileTabKey =
    rawTab === 'insights' || rawTab === 'settings' ? rawTab : 'overview';

  const [username, setUsername] = useState(initialData.username || '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialData.avatarUrl);
  const [editOpen, setEditOpen] = useState(false);

  const displayName = username || initialData.email?.split('@')[0] || 'User';
  const initial = displayName.slice(0, 1).toUpperCase();

  return (
    <div className="w-full space-y-5 font-[family-name:var(--font-body),Inter,sans-serif]">
      <ProfileHero
        variant={activeTab === 'overview' ? 'full' : 'slim'}
        displayName={displayName}
        initial={initial}
        avatarUrl={avatarUrl}
        memberSince={initialData.memberSince}
        onEditProfile={() => setEditOpen(true)}
      />

      <ProfileTabs
        activeTab={activeTab}
        onChange={(tab) => router.replace(`/profile?tab=${tab}`, { scroll: false })}
      />

      {activeTab === 'overview' && <OverviewTab data={initialData} />}
      {activeTab === 'insights' && <InsightsTab data={initialData} />}
      {activeTab === 'settings' && (
        <SettingsClient
          initialData={initialSettings}
          usernameOverride={username}
          onOpenEditProfile={() => setEditOpen(true)}
          onDataDeleted={() => router.refresh()}
        />
      )}

      {/* Mobile-only Sign out button */}
      {user && (
        <div className="pt-2 md:hidden">
          <button
            type="button"
            disabled={signingOut}
            onClick={async () => {
              if (signingOut) return;
              setSigningOut(true);
              try {
                await signOut();
              } finally {
                setSigningOut(false);
              }
            }}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-[12px] border border-[#26233b] bg-[#14131c] text-sm font-semibold text-[#a9a5c4] transition-colors hover:border-[#7f2a2a] hover:bg-[#1a1114] hover:text-[#fca5a5] disabled:opacity-50 cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
          </button>
        </div>
      )}

      <EditProfileModal
        open={editOpen}
        initialUsername={username}
        initialAvatarUrl={avatarUrl}
        initialLetter={initial}
        onClose={() => setEditOpen(false)}
        onSaved={(next) => {
          setUsername(next.username);
          setAvatarUrl(next.avatarUrl);
        }}
      />
    </div>
  );
}

export function ProfileClient({
  initialData,
  initialSettings,
}: {
  initialData: ProfileStatsData;
  initialSettings: SettingsInitialData;
}) {
  return (
    <Suspense fallback={<AnimeRowSkeleton count={4} />}>
      <ProfileContent initialData={initialData} initialSettings={initialSettings} />
    </Suspense>
  );
}
