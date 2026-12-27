import Link from 'next/link';
import { AnimyxLogo } from '@/components/brand/AnimyxLogo';

const MAIN_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/explore', label: 'Explore' },
  { href: '/calendar', label: 'Calendar' },
  { href: '/updates', label: 'Updates' },
  { href: '/library', label: 'Library' },
  { href: '/insights', label: 'Insights' },
  { href: '/profile', label: 'Profile' },
];

const INFO_LINKS = [
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
];

export function Footer() {
  return (
    <footer className="mt-12 border-t border-border/80 pt-8 pb-5 text-xs text-muted">
      <div className="flex flex-col gap-10 pb-8 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm space-y-3">
          <Link
            href="/"
            aria-label="Animyx home"
            className="inline-flex shrink-0 items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <AnimyxLogo size={28} withWordmark />
          </Link>
          <p className="text-xs leading-relaxed text-muted sm:text-sm">
            Track anime, explore seasonal releases, and follow your favorites.
          </p>
          <div className="pt-0.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-2.5 py-1 text-[10px] font-semibold text-accent">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-success shadow-[0_0_6px_#4ade80]"
              />
              <span>AniList Sync Active</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 sm:gap-16">
          <nav aria-label="Footer navigation" className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-text">
              Browse
            </p>
            <ul className="grid grid-cols-2 gap-x-7 gap-y-2 text-xs sm:text-sm">
              {MAIN_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Legal and info" className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-text">
              Animyx
            </p>
            <ul className="grid grid-cols-2 gap-x-7 gap-y-2 text-xs sm:text-sm">
              {INFO_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-2 border-t border-border/50 pt-5 text-xs text-muted sm:flex-row sm:items-center">
        <p>© {new Date().getFullYear()} Animyx. Data from AniList. No streaming.</p>
        <p>
          <a
            href="https://mydublist.com"
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Dub data © MyDubList (CC BY 4.0)
          </a>
        </p>
      </div>
    </footer>
  );
}
