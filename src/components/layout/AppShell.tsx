'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BellRing,
  Bookmark,
  Building2,
  CalendarDays,
  Compass,
  Home,
  LogIn,
  LogOut,
  type LucideIcon,
} from 'lucide-react';
import { AnimyxLogo } from '@/components/brand/AnimyxLogo';
import { AnimyxWordmark } from '@/components/brand/AnimyxWordmark';
import { TopBarClock, TopBarUpNext } from '@/components/layout/TopBarWidgets';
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
    href: '/discover',
    label: 'Discover',
    icon: Compass,
    match: (p) => p.startsWith('/discover') || p.startsWith('/anime/'),
  },
  {
    href: '/calendar',
    label: 'Calendar',
    icon: CalendarDays,
    match: (p) => p.startsWith('/calendar'),
  },
  {
    href: '/library',
    label: 'Library',
    icon: Bookmark,
    match: (p) => p.startsWith('/library') || p.startsWith('/lists'),
  },
  {
    href: '/studios',
    label: 'Studios',
    icon: Building2,
    match: (p) => p.startsWith('/studios'),
  },
  {
    href: '/updates',
    label: 'Updates',
    icon: BellRing,
    match: (p) => p.startsWith('/updates') || p.startsWith('/news'),
  },
];

const XP_RING_RADIUS = 22;
const XP_RING_CIRCUMFERENCE = 2 * Math.PI * XP_RING_RADIUS;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const xpGradId = useId();
  const { user, entries, profileUsername, profileLevel, signOut } = useLibrary();
  const [signingOut, setSigningOut] = useState(false);

  // Derive XP progress to next level using the same formula as src/lib/actions/profile.ts
  const { displayLevel, xpProgress } = useMemo(() => {
    let completedCount = 0;
    let ratedCount = 0;
    for (const row of entries.values()) {
      if (row.status === 'completed') completedCount += 1;
      if (row.rating !== null) ratedCount += 1;
    }
    const xp = Math.max(0, entries.size * 25 + completedCount * 100 + ratedCount * 25);
    const derivedLevel = Math.floor(Math.sqrt(xp / 50)) + 1;
    const lvl = Math.max(1, profileLevel || derivedLevel);
    const floorXp = 50 * Math.pow(lvl - 1, 2);
    const nextXp = 50 * Math.pow(lvl, 2);
    const ratio = Math.min(1, Math.max(0, (xp - floorXp) / Math.max(1, nextXp - floorXp)));
    return { displayLevel: lvl, xpProgress: ratio };
  }, [entries, profileLevel]);

  const isAuthPage =
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password';
  if (isAuthPage) return <>{children}</>;

  const displayName =
    profileUsername ||
    (user?.user_metadata?.username as string | undefined) ||
    user?.email?.split('@')[0] ||
    'Guest';
  const avatarInitial = displayName.slice(0, 1).toUpperCase();
  const isProfileActive = pathname.startsWith('/profile') || pathname.startsWith('/settings');

  const safeReturn = safeNext(pathname || '/');
  const loginHref =
    safeReturn !== '/' ? `/login?next=${encodeURIComponent(safeReturn)}` : '/login';

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-bg text-text">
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
        <div aria-hidden="true" className="my-[3px] h-[2px] w-10 shrink-0 bg-[#26223a]" />

        {/* Nav Items */}
        <nav aria-label="Main" className="flex w-full flex-col items-center gap-2">
          {RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname);

            return (
              <div key={item.href} className="relative flex w-full items-center justify-center">
                {/* Active left-edge glowing blade */}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 h-12 w-[5px] -translate-y-1/2 rounded-r-[5px] bg-gradient-to-b from-[#a78bfa] to-[#e879f9] shadow-[0_0_14px_#c026d3] motion-reduce:shadow-none"
                  />
                )}

                <Link
                  href={item.href}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex h-[76px] w-[92px] shrink-0 flex-col items-center justify-center gap-[7px] rounded-[20px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] motion-reduce:transition-none',
                    active
                      ? 'text-white'
                      : 'text-[#a59fc4] hover:bg-[#1c1930] hover:text-white focus-visible:text-white',
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 -skew-x-[10deg] rounded-[18px] bg-[linear-gradient(135deg,#6d28d9,#c026d3)] shadow-[0_0_26px_rgba(192,38,211,0.5)] motion-reduce:shadow-none"
                    />
                  )}

                  <Icon
                    className="relative z-10 h-6 w-6 shrink-0"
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

        {/* Flexible Spacer */}
        <div className="min-h-0 flex-1" />

        {/* Thin Bottom Divider (44px x 2px) */}
        <div aria-hidden="true" className="my-[3px] h-[2px] w-11 shrink-0 bg-[#26223a]" />

        {/* Bottom Auth Item (92x76, radius 20) */}
        {user ? (
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            aria-label="Sign out"
            className="flex h-[76px] w-[92px] shrink-0 flex-col items-center justify-center gap-[7px] rounded-[20px] text-[#a59fc4] transition-colors hover:bg-[rgba(251,113,133,0.12)] hover:text-[#fda4af] focus-visible:bg-[rgba(251,113,133,0.12)] focus-visible:text-[#fda4af] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] disabled:opacity-50 cursor-pointer motion-reduce:transition-none"
          >
            <LogOut className="h-6 w-6 shrink-0" strokeWidth={1.8} aria-hidden="true" />
            <span
              aria-hidden="true"
              className="whitespace-nowrap text-center font-heading text-xs font-semibold leading-none"
            >
              Sign out
            </span>
          </button>
        ) : (
          <Link
            href={loginHref}
            aria-label="Sign in"
            className="flex h-[76px] w-[92px] shrink-0 flex-col items-center justify-center gap-[7px] rounded-[20px] text-[#a59fc4] transition-colors hover:bg-[#1c1930] hover:text-white focus-visible:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] motion-reduce:transition-none"
          >
            <LogIn className="h-6 w-6 shrink-0" strokeWidth={1.8} aria-hidden="true" />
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
      <div className="flex min-h-screen min-w-0 flex-col px-8 pt-4 pb-[calc(96px+env(safe-area-inset-bottom))] md:pt-[14px] md:pr-8 md:pb-6 md:pl-[166px]">
        <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col">
          {/* TOP BAR (md and up) */}
          <header className="sticky top-[14px] z-20 mb-[14px] hidden h-16 items-center gap-4 overflow-hidden rounded-[22px] border border-[#26223a] bg-[#12101a] px-5 md:flex">
            {/* Faint screentone dots in right 380px */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-[380px]"
              style={{
                backgroundImage:
                  'radial-gradient(circle, rgba(167,139,250,.3) 1.2px, transparent 1.7px)',
                backgroundSize: '9px 9px',
                maskImage: 'linear-gradient(to right, transparent, black 75%)',
                WebkitMaskImage: 'linear-gradient(to right, transparent, black 75%)',
              }}
            />

            {/* Left: ANIMYX Brush Wordmark */}
            <div className="relative z-10 flex shrink-0 items-center">
              <AnimyxWordmark height={37} />
            </div>

            {/* Up Next Pill (right after ANIMYX wordmark) */}
            <TopBarUpNext />

            {/* Spacer */}
            <div aria-hidden="true" className="hidden min-w-0 flex-1 lg:block" />

            {/* Search Field (shrinks first at 768/1024) */}
            <div className="relative z-10 flex min-w-0 flex-1 justify-end lg:flex-initial lg:w-[320px]">
              <SearchBar placeholder="Search anime..." enableGlobalShortcut />
            </div>

            {/* Live IST · JST Clock */}
            <TopBarClock />

            {/* Far Right: Profile Avatar + XP Ring OR Sign in Ghost Button */}
            <div className="relative z-10 flex shrink-0 items-center">
              {user ? (
                <Link
                  href="/profile"
                  aria-label={`Profile, level ${displayLevel}`}
                  aria-current={isProfileActive ? 'page' : undefined}
                  className="relative flex h-[52px] w-[52px] items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
                >
                  <svg
                    width="52"
                    height="52"
                    viewBox="0 0 52 52"
                    aria-hidden="true"
                    className="absolute inset-0"
                  >
                    <defs>
                      <linearGradient id={xpGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#a78bfa" />
                        <stop offset="100%" stopColor="#e879f9" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="26"
                      cy="26"
                      r={XP_RING_RADIUS}
                      fill="none"
                      stroke="#26223a"
                      strokeWidth="3"
                    />
                    <circle
                      cx="26"
                      cy="26"
                      r={XP_RING_RADIUS}
                      fill="none"
                      stroke={`url(#${xpGradId})`}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={XP_RING_CIRCUMFERENCE}
                      strokeDashoffset={XP_RING_CIRCUMFERENCE * (1 - xpProgress)}
                      transform="rotate(-90 26 26)"
                    />
                  </svg>

                  <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(135deg,#6d28d9,#c026d3)] font-heading text-xs font-bold text-white">
                    {avatarInitial}
                  </span>

                  <span className="absolute -right-1 -bottom-0.5 rounded-[7px] border border-[#2f2a4d] bg-[#1b1830] px-1.5 py-[1px] font-heading text-[10px] leading-tight font-bold text-[#e9e5ff] tabular-nums">
                    LV {displayLevel}
                  </span>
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

          <main className="animate-page-fade w-full flex-1">
            {children}
          </main>
        </div>
      </div>

      {/* MOBILE BOTTOM DOCK (below md, layout unchanged) */}
      <nav
        aria-label="Main"
        style={{ bottom: 'calc(14px + env(safe-area-inset-bottom))' }}
        className="fixed right-[14px] left-[14px] z-40 grid h-[68px] grid-cols-7 items-center rounded-[28px] border border-[#26223a] bg-[#12101a] px-2 shadow-2xl md:hidden"
      >
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.match(pathname);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex h-12 w-full items-center justify-center rounded-2xl transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] motion-reduce:transition-none',
                active ? '-translate-y-4 text-white' : 'text-[#a59fc4] hover:text-white',
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute h-12 w-12 -skew-x-[10deg] rounded-[15px] bg-[linear-gradient(135deg,#6d28d9,#c026d3)] shadow-[0_0_26px_rgba(192,38,211,0.5)] motion-reduce:shadow-none"
                />
              )}
              <Icon className="relative z-10 h-[22px] w-[22px]" strokeWidth={1.8} aria-hidden="true" />
            </Link>
          );
        })}

        {/* 6th Slot: Profile Avatar or Log in */}
        {user ? (
          <Link
            href="/profile"
            aria-label={`Profile (${displayName})`}
            aria-current={isProfileActive ? 'page' : undefined}
            className={cn(
              'relative flex h-12 w-full items-center justify-center rounded-2xl transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] motion-reduce:transition-none',
              isProfileActive ? '-translate-y-4 text-white' : 'text-[#a59fc4]',
            )}
          >
            {isProfileActive && (
              <span
                aria-hidden="true"
                className="absolute h-12 w-12 -skew-x-[10deg] rounded-[15px] bg-[linear-gradient(135deg,#6d28d9,#c026d3)] shadow-[0_0_26px_rgba(192,38,211,0.5)] motion-reduce:shadow-none"
              />
            )}
            <span className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[linear-gradient(135deg,#6d28d9,#c026d3)] font-heading text-xs font-bold text-white ring-2 ring-[#26223a]">
              {avatarInitial}
            </span>
          </Link>
        ) : (
          <Link
            href={loginHref}
            aria-label="Log in"
            className="relative flex h-12 w-full items-center justify-center rounded-2xl text-[#a59fc4] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
          >
            <LogIn className="h-[22px] w-[22px]" strokeWidth={1.8} aria-hidden="true" />
          </Link>
        )}
      </nav>
    </div>
  );
}
