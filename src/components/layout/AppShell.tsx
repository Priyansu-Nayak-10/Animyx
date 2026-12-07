'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bookmark,
  CalendarDays,
  Compass,
  Heart,
  Home,
  ListChecks,
  LogOut,
  Newspaper,
  Search,
  Settings,
  User,
  X,
} from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { SearchBar } from '@/components/discover/SearchBar';
import { cn } from '@/lib/utils';

const SIDEBAR_GROUPS = [
  {
    label: 'Browse',
    items: [
      { href: '/', label: 'Home', icon: Home },
      { href: '/discover', label: 'Discover', icon: Compass },
      { href: '/calendar', label: 'Calendar', icon: CalendarDays },
      { href: '/news', label: 'News', icon: Newspaper },
    ],
  },
  {
    label: 'My stuff',
    items: [
      { href: '/library', label: 'Library', icon: Bookmark },
      { href: '/wishlist', label: 'Wishlist', icon: Heart },
      { href: '/lists', label: 'Lists', icon: ListChecks },
    ],
  },
  {
    label: 'You',
    items: [
      { href: '/profile', label: 'Profile', icon: User },
      { href: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const MOBILE_NAV = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/discover', label: 'Discover', icon: Compass },
  { href: '/library', label: 'Library', icon: Bookmark },
  { href: '/wishlist', label: 'Wishlist', icon: Heart },
  { href: '/profile', label: 'Profile', icon: User },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, profileUsername, profileLevel, signOut } = useLibrary();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const isAuthPage = pathname === '/login' || pathname === '/signup';
  if (isAuthPage) return <>{children}</>;

  const displayName =
    profileUsername ||
    (user?.user_metadata?.username as string | undefined) ||
    user?.email?.split('@')[0] ||
    'Guest';
  const avatarInitial = displayName.slice(0, 1).toUpperCase();

  return (
    <div className="relative flex min-h-screen bg-bg text-text">
      {/* Subtle violet radial glow behind page background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_70%_50%_at_55%_-10%,rgba(124,58,237,0.16),transparent_65%)]"
      />

      {/* Desktop 220px Fixed Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[220px] border-r border-border bg-surface/95 backdrop-blur-xl md:flex md:flex-col md:justify-between md:p-3">
        <div className="space-y-4 overflow-y-auto">
          <Link
            href="/"
            className="flex min-h-11 items-center px-3 font-heading text-xl font-bold tracking-tight text-text"
          >
            ANIM<span className="text-accent">YX</span>
          </Link>

          <nav aria-label="Primary navigation" className="space-y-4">
            {SIDEBAR_GROUPS.map((group) => (
              <div key={group.label} className="space-y-1">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted/70">
                  {group.label}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-all',
                        active
                          ? 'accent-gradient text-white ring-1 ring-inset ring-white/20 shadow-sm'
                          : 'text-muted hover:bg-white/[0.04] hover:text-text',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Bottom Profile Mini Card */}
        <div className="mt-3 border-t border-border pt-3">
          {user ? (
            <div className="rounded-xl border border-border bg-elevated/60 p-2.5">
              <Link href="/profile" className="flex items-center gap-2.5 rounded-lg p-1 hover:bg-white/[0.03]">
                <div className="accent-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">
                  {avatarInitial}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-text">{displayName}</p>
                  <p className="text-[11px] text-accent">Level {profileLevel}</p>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                className="mt-1.5 flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-xs font-medium text-muted transition-colors hover:bg-status-dropped/10 hover:text-status-dropped cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="accent-gradient flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-white"
            >
              Sign In
            </Link>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden pb-20 md:pl-[220px] md:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-border bg-bg/85 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 md:px-6">
            <Link
              href="/"
              className="font-heading text-lg font-bold tracking-tight text-text md:hidden"
            >
              ANIM<span className="text-accent">YX</span>
            </Link>

            <div className="hidden flex-1 md:block">
              <SearchBar enableGlobalShortcut />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Toggle search"
                onClick={() => setMobileSearchOpen((v) => !v)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-surface text-muted md:hidden"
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
            <div className="border-t border-border p-3 md:hidden">
              <SearchBar />
            </div>
          )}
        </header>

        <main key={pathname} className="animate-page-fade mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (5 tabs) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-surface/95 backdrop-blur-xl md:hidden"
      >
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === '/'
              ? pathname === '/'
              : item.href === '/profile'
                ? pathname.startsWith('/profile') ||
                  pathname.startsWith('/lists') ||
                  pathname.startsWith('/news') ||
                  pathname.startsWith('/settings') ||
                  pathname.startsWith('/calendar')
                : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium',
                active ? 'text-accent' : 'text-muted',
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
