'use client';

import { BarChart3, Settings, User, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ProfileTabKey = 'overview' | 'insights' | 'settings';

interface ProfileTabsProps {
  activeTab: ProfileTabKey;
  onChange: (tab: ProfileTabKey) => void;
}

const PROFILE_TABS: Array<{ key: ProfileTabKey; label: string; icon: LucideIcon }> = [
  { key: 'overview', label: 'Overview', icon: User },
  { key: 'insights', label: 'Insights', icon: BarChart3 },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export function ProfileTabs({ activeTab, onChange }: ProfileTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Profile sections"
      className="no-scrollbar mt-4 flex items-center gap-2.5 overflow-x-auto px-0.5 pt-1.5 pb-3"
    >
      {PROFILE_TABS.map((tab) => {
        const Icon = tab.icon;
        const active = tab.key === activeTab;
        return (
          <button
            key={tab.key}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(tab.key)}
            className={cn(
              'flex shrink-0 items-center gap-[9px] rounded-xl border px-[18px] py-[11px] text-[0.9rem] font-medium transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed] motion-reduce:transition-none',
              active
                ? 'border-transparent bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_6px_22px_rgba(192,38,211,0.45)] motion-reduce:shadow-none'
                : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[#b9b5d6] hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)]',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
