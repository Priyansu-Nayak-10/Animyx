'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bookmark,
  CalendarDays,
  Compass,
  Home,
  LogOut,
  Newspaper,
  Settings,
  User,
  X,
} from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { SearchBar } from '@/components/discover/SearchBar';
import { cn } from '@/lib/utils';

const RAIL_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/discover', label: 'Discover', icon: Compass },
  { href: '/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/library', label: 'Library', icon: Bookmark },
  { href: '/news', label: 'News', icon: Newspaper },
  { href: '/profile', label: 'Profile', icon: User },
];

const MOBILE_DOCK = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/discover', label: 'Discover', icon: Compass },
  { href: '/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/library', label: 'Library', icon: Bookmark },
];

const YOU_SHEET_ITEMS = [
  { href: '/news', label: 'News', icon: Newspaper },
  { href: '/profile', label: 'Profile', icon: User },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, profileUsername, profileLevel, signOut } = useLibrary();
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [youSheetOpen, setYouSheetOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setAvatarMenuOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAvatarMenuOpen(false);
        setYouSheetOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const isAuthPage = pathname === '/login' || pathname === '/signup';
  if (isAuthPage) return <>{children}</>;

  const displayName =
    profileUsername ||
    (user?.user_metadata?.username as string | undefined) ||
    user?.email?.split('@')[0] ||
    'Guest';
  const avatarInitial = displayName.slice(0, 1).toUpperCase();

  const isYouActive =
    pathname.startsWith('/news') ||
    pathname.startsWith('/profile');

  return (
    <div className="relative flex min-h-screen bg-bg text-text">
      {/* Subtle violet radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_70%_50%_at_55%_-10%,rgba(124,58,237,0.14),transparent_65%)]"
      />

      {/* Desktop >=1024px: Slim 56px Fixed Icon Rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-14 flex-col items-center justify-between border-r border-border bg-nav py-3 lg:flex">
        <div className="flex flex-col items-center gap-3">
          <Link
            href="/"
            aria-label="Animyx Home"
            className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-white/[0.05]"
          >
            <Image
              src="/brand/animyx-icon.svg"
              alt="Animyx"
              width={32}
              height={32}
              priority
              className="h-8 w-8"
            />
          </Link>

          <nav aria-label="Primary navigation" className="flex flex-col items-center gap-1.5">
            {RAIL_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group relative flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-150',
                    active
                      ? 'accent-gradient text-white shadow-sm'
                      : 'text-muted hover:bg-white/[0.06] hover:text-text',
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span className="pointer-events-none absolute left-13 z-50 whitespace-nowrap rounded-lg border border-border bg-elevated px-2.5 py-1 text-xs font-medium text-text opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom User Avatar + Level */}
        <div className="flex flex-col items-center gap-1 pb-2">
          {user ? (
            <Link
              href="/profile"
              aria-label={`${displayName} · Level ${profileLevel}`}
              className="group relative flex flex-col items-center gap-1"
            >
              <div className="accent-gradient flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white">
                {avatarInitial}
              </div>
              <span className="text-[10px] font-semibold text-accent tabular-nums">
                Lv {profileLevel}
              </span>
              <span className="pointer-events-none absolute left-13 z-50 whitespace-nowrap rounded-lg border border-border bg-elevated px-2.5 py-1 text-xs font-medium text-text opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                {displayName} · Level {profileLevel}
              </span>
            </Link>
          ) : (
            <Link
              href="/login"
              aria-label="Sign in"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-muted hover:border-accent/60 hover:text-text"
            >
              In
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden pb-24 lg:pl-14 lg:pb-0">
        {/* Global Top Bar inside Content Area */}
        <header className="sticky top-0 z-20 border-b border-border bg-bg/85 backdrop-blur-xl">
          <div className="flex h-14 w-full max-w-[1680px] items-center justify-between gap-3 px-4 md:px-6">
            <Link
              href="/"
              aria-label="Animyx Home"
              className="flex shrink-0 items-center"
            >
              <Image
                src="/brand/animyx-icon.svg"
                alt="Animyx"
                width={28}
                height={28}
                priority
                className="h-7 w-7 sm:hidden"
              />
              <Image
                src="/brand/animyx-logo-dark-bg.svg"
                alt="Animyx"
                width={144}
                height={36}
                priority
                className="hidden h-7 w-auto sm:block lg:h-9"
              />
            </Link>

            <div className="flex-1 max-w-md">
              <SearchBar enableGlobalShortcut />
            </div>

            {/* Avatar Menu */}
            <div ref={menuRef} className="relative">
              {user ? (
                <>
                  <button
                    type="button"
                    aria-label="Open account menu"
                    aria-expanded={avatarMenuOpen}
                    onClick={() => setAvatarMenuOpen((o) => !o)}
                    className="accent-gradient flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm cursor-pointer"
                  >
                    {avatarInitial}
                  </button>

                  {avatarMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 z-50 mt-2 w-48 overflow-hidden rounded-2xl border border-border bg-elevated p-1.5 shadow-2xl"
                    >
                      <div className="border-b border-border px-3 py-2">
                        <p className="truncate text-xs font-semibold text-text">{displayName}</p>
                        <p className="text-[11px] text-accent">Level {profileLevel}</p>
                      </div>
                      <Link
                        href="/profile"
                        role="menuitem"
                        onClick={() => setAvatarMenuOpen(false)}
                        className="mt-1 flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-text hover:bg-white/5"
                      >
                        <User className="h-4 w-4 text-muted" aria-hidden="true" />
                        Profile
                      </Link>
                      <Link
                        href="/profile?tab=settings"
                        role="menuitem"
                        onClick={() => setAvatarMenuOpen(false)}
                        className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-text hover:bg-white/5"
                      >
                        <Settings className="h-4 w-4 text-muted" aria-hidden="true" />
                        Settings
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          void signOut();
                        }}
                        className="mt-1 flex min-h-10 w-full items-center gap-2.5 rounded-xl border-t border-border px-3 pt-1 text-left text-xs font-medium text-danger hover:bg-danger-border/20 cursor-pointer"
                      >
                        <LogOut className="h-4 w-4" aria-hidden="true" />
                        Sign out
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <Link
                  href="/login"
                  className="accent-gradient flex min-h-10 items-center rounded-[11px] px-4 text-xs font-semibold text-white"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        </header>

        <main key={pathname} className="animate-page-fade w-full max-w-[1680px] flex-1 px-4 py-5 md:px-6 md:py-6">
          {children}
        </main>
      </div>

      {/* Mobile <1024px: Floating Bottom Dock Pill */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-border bg-nav/95 px-2 py-1.5 shadow-2xl backdrop-blur-xl lg:hidden"
      >
        {MOBILE_DOCK.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-11 min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-full px-2.5 text-[10px] font-medium transition-colors',
                active ? 'bg-accent-tint text-accent' : 'text-muted hover:text-text',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          aria-label="Open You menu"
          aria-expanded={youSheetOpen}
          onClick={() => setYouSheetOpen(true)}
          className={cn(
            'flex min-h-11 min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-full px-2.5 text-[10px] font-medium transition-colors cursor-pointer',
            isYouActive ? 'bg-accent-tint text-accent' : 'text-muted hover:text-text',
          )}
        >
          <User className="h-4 w-4" aria-hidden="true" />
          <span>You</span>
        </button>
      </nav>

      {/* Mobile "You" Sheet */}
      {youSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setYouSheetOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More navigation"
            className="w-full max-w-md rounded-t-2xl border border-border bg-card p-5 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="font-heading text-base font-semibold text-text">More</span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setYouSheetOpen(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-muted hover:text-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1">
              {YOU_SHEET_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setYouSheetOpen(false)}
                    className={cn(
                      'flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-medium',
                      active ? 'bg-accent-tint text-accent' : 'text-text hover:bg-white/5',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setYouSheetOpen(false);
                    void signOut();
                  }}
                  className="mt-2 flex min-h-11 w-full items-center gap-3 rounded-xl border-t border-border px-3.5 pt-2 text-left text-sm font-medium text-danger hover:bg-danger-border/20 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setYouSheetOpen(false)}
                  className="accent-gradient mt-2 flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-white"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
