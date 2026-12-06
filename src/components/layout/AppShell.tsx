'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  Bookmark,
  CalendarDays,
  Compass,
  Home,
  LogOut,
  Search,
  User,
  X,
} from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { SearchBar } from '@/components/discover/SearchBar';
import { cn } from '@/lib/utils';

const DESKTOP_NAV = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/discover', label: 'Discover', icon: Compass },
  { href: '/library', label: 'Library', icon: Bookmark },
  { href: '/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/alerts', label: 'Alerts', icon: Bell },
  { href: '/profile', label: 'Profile', icon: User },
];

const MOBILE_NAV = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/discover', label: 'Discover', icon: Compass },
  { href: '/library', label: 'Library', icon: Bookmark },
  { href: '/alerts', label: 'Alerts', icon: Bell },
  { href: '/profile', label: 'Profile', icon: User },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, signOut } = useLibrary();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const isAuthPage = pathname === '/login' || pathname === '/signup';
  if (isAuthPage) return <>{children}</>;

  const avatarInitial = (user?.user_metadata?.username || user?.email || 'A').slice(0, 1).toUpperCase();

  return (
    <div className="flex min-h-screen bg-[#0B0B10] text-[#F2F2F7]">
      {/* Desktop 200px Left Sidebar */}
      <aside className="hidden w-[200px] shrink-0 border-r border-[#2A2A38] bg-[#14141C] md:block">
        <div className="sticky top-0 flex h-screen flex-col justify-between p-3">
          <div className="space-y-6">
            <Link
              href="/"
              className="flex min-h-11 items-center px-3 font-heading text-xl font-bold tracking-tight text-[#F2F2F7]"
            >
              ANIM<span className="text-[#A78BFA]">YX</span>
            </Link>

            <nav aria-label="Primary navigation" className="space-y-1">
              {DESKTOP_NAV.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                      active
                        ? 'bg-[#1C1C27] text-[#F2F2F7]'
                        : 'text-[#9A9AB0] hover:bg-white/[0.04] hover:text-[#F2F2F7]',
                    )}
                  >
                    <Icon className={cn('h-4 w-4 shrink-0', active && 'text-[#A78BFA]')} aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {user && (
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-[#9A9AB0] transition-colors hover:bg-[#F87171]/10 hover:text-[#F87171] cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-[#2A2A38] bg-[#0B0B10]/90 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 md:px-6">
            <Link
              href="/"
              className="font-heading text-lg font-bold tracking-tight text-[#F2F2F7] md:hidden"
            >
              ANIM<span className="text-[#A78BFA]">YX</span>
            </Link>

            <div className="hidden flex-1 md:block">
              <SearchBar />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Toggle search"
                onClick={() => setMobileSearchOpen((v) => !v)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#2A2A38] bg-[#14141C] text-[#9A9AB0] md:hidden"
              >
                {mobileSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
              </button>

              {user ? (
                <Link
                  href="/profile"
                  aria-label="Profile"
                  className="accent-gradient flex min-h-11 min-w-11 items-center justify-center rounded-xl px-3 text-sm font-bold text-white"
                >
                  {avatarInitial}
                </Link>
              ) : (
                <Link
                  href="/login"
                  className="accent-gradient flex min-h-11 items-center rounded-xl px-4 text-xs font-semibold text-white"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>

          {mobileSearchOpen && (
            <div className="border-t border-[#2A2A38] p-3 md:hidden">
              <SearchBar />
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-6">{children}</main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#2A2A38] bg-[#14141C]/95 backdrop-blur-xl md:hidden"
      >
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium',
                active ? 'text-[#A78BFA]' : 'text-[#9A9AB0]',
              )}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
