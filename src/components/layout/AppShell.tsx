'use client';

import { Suspense, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  BellRing,
  Bookmark,
  CalendarDays,
  Compass,
  Home,
  Loader2,
  LogIn,
  LogOut,
  User,
  type LucideIcon,
} from 'lucide-react';
import { AnimyxLogo } from '@/components/brand/AnimyxLogo';
import { AnimyxWordmark } from '@/components/brand/AnimyxWordmark';
import { Footer } from '@/components/layout/Footer';
import { TopBarClock, TopBarUpNext } from '@/components/layout/TopBarWidgets';
import { TopProgressBar } from '@/components/layout/TopProgressBar';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { SearchBar } from '@/components/discover/SearchBar';
import { safeNext } from '@/lib/auth/safeNext';
import { cn } from '@/lib/utils';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
}

const RAIL_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Home',
    icon: Home,
    match: (p) => p === '/',
  },
  {
    href: '/explore',
    label: 'Explore',
    icon: Compass,
    match: (p) =>
      p.startsWith('/explore') ||
      p.startsWith('/studios') ||
      p.startsWith('/anime/'),
  },
  {
    href: '/calendar',
    label: 'Calendar',
    icon: CalendarDays,
    match: (p) => p.startsWith('/calendar'),
  },
  {
    href: '/updates',
    label: 'Updates',
    icon: BellRing,
    match: (p) => p.startsWith('/updates'),
  },
  {
    href: '/library',
    label: 'Library',
    icon: Bookmark,
    match: (p) => p.startsWith('/library'),
  },
  {
    href: '/insights',
    label: 'Insights',
    icon: BarChart3,
    match: (p) => p.startsWith('/insights'),
  },
];

const MOBILE_DOCK_ITEMS: NavItem[] = [
  ...RAIL_ITEMS,
  {
    href: '/profile',
    label: 'Profile',
    icon: User,
    match: (p) => p.startsWith('/profile'),
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, profileUsername, profileAvatarUrl, signOut, signingOut } = useLibrary();
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const effectiveAvatarUrl =
    profileAvatarUrl && profileAvatarUrl !== failedAvatarUrl ? profileAvatarUrl : null;

  const isAuthPage =
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password';
  if (isAuthPage || (pathname === '/' && !user)) {
    return (
      <>
        <Suspense fallback={null}>
          <TopProgressBar />
        </Suspense>
        {children}
      </>
    );
  }

  const displayName =
    profileUsername ||
    (user?.user_metadata?.username as string | undefined) ||
    user?.email?.split('@')[0] ||
    'Guest';
  const avatarInitial = displayName.slice(0, 1).toUpperCase();

  const safeReturn = safeNext(pathname || '/');
  const loginHref =
    safeReturn !== '/' ? `/login?next=${encodeURIComponent(safeReturn)}` : '/login';

  const handleSignOut = async () => {
    if (signingOut) return;
    await signOut();
  };

  return (
    <div className="relative min-h-screen bg-bg text-text">
      <Suspense fallback={null}>
        <TopProgressBar />
      </Suspense>
      {/* Subtle violet radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_70%_50%_at_55%_-10%,rgba(124,58,237,0.14),transparent_65%)]"
      />

      {/* DESKTOP RAIL (md and up) */}
      <aside className="fixed top-[14px] bottom-[14px] left-[14px] z-30 hidden w-[120px] flex-col items-center overflow-y-auto rounded-[32px] border border-[#26223a] bg-[#12101a] pt-6 pb-[22px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex">
        {/* Top Logo Badge (58px) */}
        <Link
          href="/"
          aria-label="Animyx home"
          className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-2xl transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] motion-reduce:transition-none"
        >
          <AnimyxLogo size={58} priority />
        </Link>

        {/* 40px x 2px divider */}
        <div aria-hidden="true" className="my-3 h-[2px] w-10 shrink-0 bg-[#26223a]" />

        {/* Nav Items (evenly spaced down the rail, min gap-2.5 on short screens) */}
        <nav aria-label="Main" className="flex w-full flex-1 flex-col items-center justify-evenly gap-2.5">
          {RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname);

            return (
              <div key={item.href} className="relative flex w-full items-center justify-center">
                {/* Active left-edge glowing blade */}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 h-8 w-[4px] -translate-y-1/2 rounded-r-[4px] bg-gradient-to-b from-[#a78bfa] to-[#e879f9] shadow-[0_0_12px_#c026d3] motion-reduce:shadow-none"
                  />
                )}

                <Link
                  href={item.href}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex min-h-[44px] h-[62px] w-[84px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-[16px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] motion-reduce:transition-none',
                    active
                      ? 'text-white'
                      : 'text-[#a59fc4] hover:bg-[#1c1930] hover:text-white focus-visible:text-white',
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-1 inset-y-0.5 -skew-x-[8deg] rounded-[14px] bg-[linear-gradient(135deg,#6d28d9,#c026d3)] shadow-[0_0_18px_rgba(192,38,211,0.42)] motion-reduce:shadow-none"
                    />
                  )}

                  <Icon
                    className="relative z-10 h-[22px] w-[22px] shrink-0"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />

                  <span
                    aria-hidden="true"
                    className="relative z-10 whitespace-nowrap text-center font-heading text-xs font-semibold leading-none"
                  >
                    {item.label}
                  </span>
                </Link>
              </div>
            );
          })}
        </nav>

        {/* Thin Bottom Divider (44px x 2px) */}
        <div aria-hidden="true" className="my-3 h-[2px] w-11 shrink-0 bg-[#26223a]" />

        {/* Bottom Auth Item */}
        {user ? (
          <button
            type="button"
            disabled={signingOut}
            aria-busy={signingOut}
            onClick={() => void handleSignOut()}
            aria-label={signingOut ? 'Signing out' : 'Sign out'}
            className="flex min-h-[44px] h-[62px] w-[84px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-[16px] text-[#a59fc4] transition-colors hover:bg-[rgba(251,113,133,0.12)] hover:text-[#fda4af] focus-visible:bg-[rgba(251,113,133,0.12)] focus-visible:text-[#fda4af] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer motion-reduce:transition-none"
          >
            {signingOut ? (
              <Loader2 className="h-[22px] w-[22px] shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="h-[22px] w-[22px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
            )}
            <span
              aria-hidden="true"
              className="whitespace-nowrap text-center font-heading text-xs font-semibold leading-none"
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </span>
          </button>
        ) : (
          <Link
            href={loginHref}
            aria-label="Sign in"
            className="flex min-h-[44px] h-[62px] w-[84px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-[16px] text-[#a59fc4] transition-colors hover:bg-[#1c1930] hover:text-white focus-visible:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] motion-reduce:transition-none"
          >
            <LogIn className="h-[22px] w-[22px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
            <span
              aria-hidden="true"
              className="whitespace-nowrap text-center font-heading text-xs font-semibold leading-none"
            >
              Sign in
            </span>
          </Link>
        )}
      </aside>

      {/* MAIN CONTENT AREA (offset by 14px + 120px rail + 32px gap = 166px on md+, 32px right/mobile padding) */}
      <div className="flex min-h-screen min-w-0 flex-col px-4 pt-4 pb-[calc(96px+env(safe-area-inset-bottom))] sm:px-6 md:pt-[14px] md:pr-8 md:pb-6 md:pl-[166px]">
        <div className="mx-auto flex w-full min-w-0 max-w-[1440px] flex-1 flex-col">
          {/* TOP BAR (md and up) */}
          <header className="relative z-30 mb-[14px] hidden h-16 items-center justify-between gap-4 rounded-[22px] border border-[#26223a] bg-[#12101a] px-5 md:flex lg:gap-6">
            {/* Faint screentone dots in right 380px (clipped to bar radius without clipping search dropdown) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
            >
              <div
                className="absolute inset-y-0 right-0 w-[380px]"
                style={{
                  backgroundImage:
                    'radial-gradient(circle, rgba(167,139,250,.3) 1.2px, transparent 1.7px)',
                  backgroundSize: '9px 9px',
                  maskImage: 'linear-gradient(to right, transparent, black 75%)',
                  WebkitMaskImage: 'linear-gradient(to right, transparent, black 75%)',
                }}
              />
            </div>

            {/* Left: ANIMYX Brush Wordmark */}
            <div className="relative z-10 flex shrink-0 items-center">
              <AnimyxWordmark height={37} />
            </div>

            {/* Up Next Pill */}
            <div className="relative z-10 flex shrink-0 items-center">
              <TopBarUpNext />
            </div>

            {/* Search Field (centered with equal spacing, expands cleanly up to 460px) */}
            <div className="relative z-20 flex min-w-0 flex-1 max-w-[460px]">
              <SearchBar
                placeholder="Search anime..."
                enableGlobalShortcut
              />
            </div>

            {/* Live IST · JST Clock */}
            <TopBarClock />

            {/* Far Right: Profile Avatar Link OR Sign in Ghost Button */}
            <div className="relative z-10 flex shrink-0 items-center">
              {user ? (
                <Link
                  href="/profile"
                  aria-label={`Open profile (${displayName})`}
                  aria-current={pathname.startsWith('/profile') ? 'page' : undefined}
                  className={cn(
                    'relative flex h-10 w-10 select-none items-center justify-center overflow-hidden rounded-full border bg-[linear-gradient(135deg,#6d28d9,#c026d3)] font-heading text-sm font-bold text-white transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] motion-reduce:transition-none',
                    pathname.startsWith('/profile')
                      ? 'border-[#e879f9] ring-2 ring-[#c084fc]/60 shadow-[0_0_16px_rgba(192,38,211,0.45)]'
                      : 'border-[#3b2f6b] hover:border-[#a78bfa]',
                  )}
                >
                  {effectiveAvatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={effectiveAvatarUrl}
                      alt=""
                      onError={() => setFailedAvatarUrl(effectiveAvatarUrl)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{avatarInitial}</span>
                  )}
                </Link>
              ) : (
                <Link
                  href={loginHref}
                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-[14px] border border-[#3b2f6b] bg-[#1f1a38] px-4 font-heading text-[13px] font-semibold text-[#e9e5ff] transition-colors hover:border-[#a78bfa]/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] motion-reduce:transition-none"
                >
                  Sign in
                </Link>
              )}
            </div>
          </header>

          {/* MOBILE TOP SEARCH (below md, fits viewport without overflow) */}
          <div className="relative z-30 mb-3 md:hidden">
            <SearchBar placeholder="Search anime..." showShortcutHint={false} />
          </div>

          <main className="animate-page-fade w-full min-w-0 flex-1">
            {children}
          </main>
          <Footer />
        </div>
      </div>

      {/* MOBILE BOTTOM DOCK (below md, 7 destinations fitting 360px+) */}
      <nav
        aria-label="Main"
        style={{ bottom: 'calc(14px + env(safe-area-inset-bottom))' }}
        className="fixed right-[14px] left-[14px] z-40 grid h-[68px] grid-cols-7 items-center rounded-[28px] border border-[#26223a] bg-[#12101a] px-1.5 shadow-2xl sm:px-2 md:hidden"
      >
        {MOBILE_DOCK_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.match(pathname);
          const isProfileSlot = item.href === '/profile';

          return (
            <Link
              key={item.href}
              href={isProfileSlot && !user ? loginHref : item.href}
              aria-label={isProfileSlot && !user ? 'Sign in' : item.label}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex h-12 w-full items-center justify-center rounded-2xl transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] motion-reduce:transition-none',
                active ? '-translate-y-4 text-white' : 'text-[#a59fc4] hover:text-white',
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute h-9 w-9 -skew-x-[10deg] rounded-[14px] bg-[linear-gradient(135deg,#6d28d9,#c026d3)] shadow-[0_0_26px_rgba(192,38,211,0.5)] sm:h-11 sm:w-11 motion-reduce:shadow-none"
                />
              )}
              {isProfileSlot && user ? (
                <span className="relative z-10 flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-[linear-gradient(135deg,#6d28d9,#c026d3)] font-heading text-xs font-bold text-white ring-2 ring-[#26223a]">
                  {effectiveAvatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={effectiveAvatarUrl}
                      alt=""
                      onError={() => setFailedAvatarUrl(effectiveAvatarUrl)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    avatarInitial
                  )}
                </span>
              ) : (
                <Icon className="relative z-10 h-5 w-5 sm:h-[22px] sm:w-[22px]" strokeWidth={1.8} aria-hidden="true" />
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
