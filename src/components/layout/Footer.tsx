import Link from 'next/link';
import { AnimyxLogo } from '@/components/brand/AnimyxLogo';

const MAIN_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/explore', label: 'Explore' },
  { href: '/calendar', label: 'Calendar' },
  { href: '/library', label: 'Library' },
  { href: '/updates', label: 'Updates' },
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
    <footer className="mt-12 border-t border-border/80 pt-7 pb-4 text-xs text-muted">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-sm space-y-2">
          <Link
            href="/"
            aria-label="Animyx home"
            className="inline-flex shrink-0 items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
          >
            <AnimyxLogo size={28} withWordmark />
          </Link>
          <p className="text-xs leading-relaxed text-muted">
            Track anime, explore seasonal releases, and follow your favorites.
          </p>
        </div>

        <div className="flex flex-wrap gap-8 sm:gap-12">
          <nav aria-label="Footer navigation" className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-label">
              Browse
            </p>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5">
              {MAIN_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Legal and info" className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-label">
              Animyx
            </p>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5">
              {INFO_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>

      <div className="mt-6 flex flex-col justify-between gap-2 border-t border-border/50 pt-4 text-[11px] text-muted sm:flex-row sm:items-center">
        <p>© {new Date().getFullYear()} Animyx. Data from AniList. No streaming.</p>
        <p>
          <a
            href="https://mydublist.com"
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
          >
            Dub data © MyDubList (CC BY 4.0)
          </a>
        </p>
      </div>
    </footer>
  );
}
