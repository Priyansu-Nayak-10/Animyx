'use client';

import { Suspense, useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, LogOut } from 'lucide-react';
import { getAdminDashboardAction, type AdminDashboardData } from '@/lib/actions/admin';
import type { ProfileStatsData } from '@/lib/actions/profile';
import { getSettingsInitialDataAction } from '@/lib/actions/settings';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { SettingsClient, type SettingsInitialData } from '@/components/settings/SettingsClient';
import { AnimeRowSkeleton, Skeleton } from '@/components/ui/Skeletons';
import { doneTopLoader, startTopLoader } from '@/lib/topLoader';
import { ProfileHero } from './ProfileHero';
import { ProfileTabs, type ProfileTabKey } from './ProfileTabs';
import { OverviewTab } from './OverviewTab';
import { InsightsTab } from './InsightsTab';
import { AdminTab } from './AdminTab';
import { EditProfileModal } from './EditProfileModal';

function ProfileTabSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading tab" className="space-y-5">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full rounded-[20px]" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Skeleton className="h-52 w-full rounded-[20px]" />
        <Skeleton className="h-52 w-full rounded-[20px]" />
      </div>
    </div>
  );
}

function ProfileContent({
  initialData,
  initialSettings,
  initialAdminData,
}: {
  initialData: ProfileStatsData;
  initialSettings: SettingsInitialData | null;
  initialAdminData: AdminDashboardData | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, signOut, signingOut } = useLibrary();
  const [isPending, startTransition] = useTransition();
  const [pendingTab, setPendingTab] = useState<ProfileTabKey | null>(null);
  const [settingsData, setSettingsData] = useState<SettingsInitialData | null>(initialSettings);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [adminData, setAdminData] = useState<AdminDashboardData | null>(initialAdminData);
  const [adminError, setAdminError] = useState<string | null>(null);
  const settingsInFlightRef = useRef(false);
  const adminInFlightRef = useRef(false);

  const rawTab = searchParams.get('tab');
  const activeTab: ProfileTabKey =
    rawTab === 'insights' || rawTab === 'settings'
      ? rawTab
      : rawTab === 'admin' && initialData.isAdmin
        ? 'admin'
        : 'overview';

  useEffect(() => {
    if (!pendingTab) return;
    if (activeTab === pendingTab || !isPending) {
      const id = window.setTimeout(() => {
        setPendingTab(null);
        doneTopLoader('profile-tab');
      }, 0);
      return () => window.clearTimeout(id);
    }
  }, [activeTab, pendingTab, isPending]);

  useEffect(() => {
    const onPopState = () => {
      setPendingTab(null);
      doneTopLoader('profile-tab');
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      doneTopLoader('profile-tab');
    };
  }, []);

  const loadSettingsTab = useCallback(() => {
    if (settingsInFlightRef.current) return;
    settingsInFlightRef.current = true;
    setSettingsError(null);
    void getSettingsInitialDataAction()
      .then((res) => {
        if (res.data) {
          setSettingsData(res.data);
        } else {
          setSettingsError(res.error || 'Could not load settings. Please try again.');
        }
      })
      .catch(() => {
        setSettingsError('Could not load settings. Please try again.');
      })
      .finally(() => {
        settingsInFlightRef.current = false;
      });
  }, []);

  const loadAdminTab = useCallback(() => {
    if (adminInFlightRef.current) return;
    adminInFlightRef.current = true;
    setAdminError(null);
    void getAdminDashboardAction()
      .then((res) => {
        if (res.data) {
          setAdminData(res.data);
        } else {
          setAdminError(res.error || 'Could not load admin dashboard. Please try again.');
        }
      })
      .catch(() => {
        setAdminError('Could not load admin dashboard. Please try again.');
      })
      .finally(() => {
        adminInFlightRef.current = false;
      });
  }, []);

  useEffect(() => {
    if (activeTab === 'settings' && !settingsData && !settingsError) {
      const id = window.setTimeout(() => loadSettingsTab(), 0);
      return () => window.clearTimeout(id);
    }
    if (activeTab === 'admin' && initialData.isAdmin && !adminData && !adminError) {
      const id = window.setTimeout(() => loadAdminTab(), 0);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [activeTab, settingsData, settingsError, adminData, adminError, initialData.isAdmin, loadSettingsTab, loadAdminTab]);

  const handleTabChange = (tab: ProfileTabKey) => {
    if (tab === activeTab && !pendingTab) {
      doneTopLoader('profile-tab');
      return;
    }
    if (tab === pendingTab) return;
    setPendingTab(tab);
    startTopLoader({
      id: 'profile-tab',
      slowAfterMs: 8000,
      timeoutMs: 15000,
      timeoutMessage: 'Could not switch tabs. Please try again.',
      onRetry: () => {
        startTransition(() => {
          router.replace(`/profile?tab=${tab}`, { scroll: false });
        });
      },
    });
    startTransition(() => {
      router.replace(`/profile?tab=${tab}`, { scroll: false });
    });
  };

  const [username, setUsername] = useState(initialData.username || '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialData.avatarUrl);
  const [editOpen, setEditOpen] = useState(false);

  const displayName = username || initialData.email?.split('@')[0] || 'User';
  const initial = displayName.slice(0, 1).toUpperCase();
  const isSwitchingTab = Boolean(pendingTab && pendingTab !== activeTab);

  return (
    <div className="w-full space-y-5 font-[family-name:var(--font-body),Inter,sans-serif]">
      <ProfileHero
        variant={(pendingTab ?? activeTab) === 'overview' ? 'full' : 'slim'}
        displayName={displayName}
        email={initialData.email}
        isAdmin={initialData.isAdmin}
        initial={initial}
        avatarUrl={avatarUrl}
        memberSince={initialData.memberSince}
        onEditProfile={() => setEditOpen(true)}
      />

      <ProfileTabs
        activeTab={pendingTab ?? activeTab}
        isAdmin={initialData.isAdmin}
        onChange={handleTabChange}
      />

      {isSwitchingTab ? (
        <ProfileTabSkeleton />
      ) : activeTab === 'settings' && !settingsData ? (
        settingsError ? (
          <div className="rounded-[20px] border border-[#7f2a2a] bg-[#1a1114] p-6 text-center">
            <p className="text-sm text-[#fca5a5]">{settingsError}</p>
            <button
              type="button"
              onClick={loadSettingsTab}
              className="mt-4 h-10 rounded-[12px] border border-[#7f2a2a] px-4 text-xs font-semibold text-[#fca5a5] transition-colors hover:bg-[#dc2626]/15 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <ProfileTabSkeleton />
        )
      ) : activeTab === 'admin' && initialData.isAdmin && !adminData ? (
        adminError ? (
          <div className="rounded-[20px] border border-[#7f2a2a] bg-[#1a1114] p-6 text-center">
            <p className="text-sm text-[#fca5a5]">{adminError}</p>
            <button
              type="button"
              onClick={loadAdminTab}
              className="mt-4 h-10 rounded-[12px] border border-[#7f2a2a] px-4 text-xs font-semibold text-[#fca5a5] transition-colors hover:bg-[#dc2626]/15 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <ProfileTabSkeleton />
        )
      ) : (
        <>
          {activeTab === 'overview' && <OverviewTab data={initialData} />}
          {activeTab === 'insights' && <InsightsTab data={initialData} />}
          {activeTab === 'settings' && settingsData && (
            <SettingsClient
              initialData={settingsData}
              usernameOverride={username}
              onOpenEditProfile={() => setEditOpen(true)}
              onDataDeleted={() => {
                setSettingsData(null);
                router.refresh();
              }}
            />
          )}
          {activeTab === 'admin' && initialData.isAdmin && adminData && (
            <AdminTab initialData={adminData} />
          )}
        </>
      )}

      {/* Mobile-only Sign out button */}
      {user && (
        <div className="pt-2 md:hidden">
          <button
            type="button"
            disabled={signingOut}
            aria-busy={signingOut}
            onClick={() => {
              if (signingOut) return;
              void signOut();
            }}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-[12px] border border-[#26233b] bg-[#14131c] text-sm font-semibold text-[#a9a5c4] transition-colors hover:border-[#7f2a2a] hover:bg-[#1a1114] hover:text-[#fca5a5] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {signingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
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
  initialSettings = null,
  initialAdminData = null,
}: {
  initialData: ProfileStatsData;
  initialSettings?: SettingsInitialData | null;
  initialAdminData?: AdminDashboardData | null;
}) {
  return (
    <Suspense fallback={<AnimeRowSkeleton count={4} />}>
      <ProfileContent
        initialData={initialData}
        initialSettings={initialSettings}
        initialAdminData={initialAdminData}
      />
    </Suspense>
  );
}
