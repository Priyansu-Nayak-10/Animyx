'use client';

import { cn } from '@/lib/utils';

export type ProfileTabKey = 'overview' | 'insights' | 'settings' | 'admin';

interface ProfileTabsProps {
  activeTab: ProfileTabKey;
  isAdmin?: boolean;
  onChange: (tab: ProfileTabKey) => void;
}

const BASE_TABS: Array<{ key: ProfileTabKey; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'insights', label: 'Insights' },
  { key: 'settings', label: 'Settings' },
];

export function ProfileTabs({ activeTab, isAdmin = false, onChange }: ProfileTabsProps) {
  const tabs = isAdmin
    ? [...BASE_TABS, { key: 'admin' as const, label: 'Admin' }]
    : BASE_TABS;

  return (
    <nav
      role="tablist"
      aria-label="Profile sections"
      className="no-scrollbar flex items-center gap-2.5 overflow-x-auto py-0.5"
    >
      {tabs.map((tab) => {
        const active = tab.key === activeTab;
        return (
          <button
            key={tab.key}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(tab.key)}
            className={cn(
              'shrink-0 rounded-xl px-4 py-[11px] text-[0.9rem] font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
              active
                ? 'bg-[linear-gradient(135deg,#a855f7,#7c3aed)] text-white'
                : 'border border-[#26233b] bg-[#14131c] text-[#a9a5c4] hover:border-[#3a2a63] hover:text-[#f2f0fa]',
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
