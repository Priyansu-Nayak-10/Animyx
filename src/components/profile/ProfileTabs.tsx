'use client';

import { cn } from '@/lib/utils';

export type ProfileTabKey = 'overview' | 'insights' | 'settings';

interface ProfileTabsProps {
  activeTab: ProfileTabKey;
  onChange: (tab: ProfileTabKey) => void;
}

const PROFILE_TABS: Array<{ key: ProfileTabKey; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'insights', label: 'Insights' },
  { key: 'settings', label: 'Settings' },
];

export function ProfileTabs({ activeTab, onChange }: ProfileTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Profile sections"
      className="no-scrollbar flex items-center gap-2.5 overflow-x-auto py-0.5"
    >
      {PROFILE_TABS.map((tab) => {
        const active = tab.key === activeTab;
        return (
          <button
            key={tab.key}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(tab.key)}
            className={cn(
              'shrink-0 rounded-[12px] px-5 py-2.5 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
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
