'use client';

import { cn } from '@/lib/utils';

export type CalendarTabKey = 'schedule' | 'birthdays';

interface CalendarTabsProps {
  activeTab: CalendarTabKey;
  onTabChange: (tab: CalendarTabKey) => void;
  followingOnly: boolean;
  onToggleFollowing: () => void;
}

export function CalendarTabs({
  activeTab,
  onTabChange,
  followingOnly,
  onToggleFollowing,
}: CalendarTabsProps) {
  const tabs: Array<{ key: CalendarTabKey; label: string }> = [
    { key: 'schedule', label: 'Weekly Schedule' },
    { key: 'birthdays', label: 'Birthdays' },
  ];

  return (
    <div className="no-scrollbar mt-4 flex items-center gap-2.5 overflow-x-auto px-0.5 pt-1.5 pb-3">
      <div role="tablist" aria-label="Calendar views" className="flex shrink-0 items-center gap-2.5">
        {tabs.map((tab) => {
          const active = tab.key === activeTab;
          return (
            <button
              key={tab.key}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onTabChange(tab.key)}
              className={cn(
                'flex shrink-0 items-center gap-[9px] rounded-xl border px-[18px] py-[11px] text-[0.9rem] font-medium transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed] motion-reduce:transition-none',
                active
                  ? 'border-transparent bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_6px_22px_rgba(192,38,211,0.45)] motion-reduce:shadow-none'
                  : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[#b9b5d6] hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)]',
              )}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <span className="flex-1" />

      {(activeTab === 'schedule' || activeTab === 'birthdays') && (
        <button
          type="button"
          role="switch"
          aria-checked={followingOnly}
          onClick={onToggleFollowing}
          style={
            followingOnly
              ? {
                  background:
                    'linear-gradient(#17102b, #17102b) padding-box, linear-gradient(135deg, #7c3aed, #c026d3) border-box',
                }
              : undefined
          }
          className={cn(
            'flex shrink-0 items-center gap-2.5 rounded-xl border py-[9px] pr-[14px] pl-4 text-[0.85rem] font-medium transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed] motion-reduce:transition-none',
            followingOnly
              ? 'border-transparent text-white shadow-[0_0_16px_rgba(192,38,211,0.35)] motion-reduce:shadow-none'
              : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[var(--ax-muted)] hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)]',
          )}
        >
          <span>Following only</span>
          <span
            aria-hidden="true"
            className={cn(
              'relative h-5 w-[34px] rounded-full transition-all duration-200 motion-reduce:transition-none',
              followingOnly
                ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)]'
                : 'bg-[#2a2940]',
            )}
          >
            <span
              className={cn(
                'absolute top-[3px] h-3.5 w-3.5 rounded-full transition-all duration-200 motion-reduce:transition-none',
                followingOnly ? 'left-[17px] bg-white' : 'left-[3px] bg-[#8f8ab5]',
              )}
            />
          </span>
        </button>
      )}
    </div>
  );
}
