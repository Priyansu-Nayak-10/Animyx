import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy Policy',
};

export default function PrivacyPage() {
  const contactEmail =
    process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || 'nayakpriyansu385@gmail.com';

  return (
    <div className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <h1 className="font-heading text-2xl font-bold text-text">Privacy Policy</h1>
      <p className="text-xs text-muted">Last updated: December 2026</p>

      <div className="space-y-3 text-sm leading-relaxed text-muted">
        <p>
          Animyx is a free anime tracking and discovery application operated by{' '}
          <span className="text-text">priyansu</span>. We collect only the minimum
          data needed to run your account and library:
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong className="text-text">Account &amp; Profile:</strong> Your email address,
            authentication session cookies, username, timezone, and optional profile avatar
            (stored in Supabase Auth, Postgres, and Supabase Storage).
          </li>
          <li>
            <strong className="text-text">Library &amp; Follows:</strong> Anime statuses, ratings,
            personal notes, tags, release follows, followed studios and creators, dub watch entries,
            and your last MyAnimeList import summary.
          </li>
          <li>
            <strong className="text-text">Telegram Alerts (optional):</strong> If you connect
            Telegram, we store your Telegram chat ID and notification preferences (new episode and
            sequel/release toggles) solely to deliver alerts.
          </li>
        </ul>
        <p>
          <strong className="text-text">Third-party services:</strong> Account authentication and
          data storage are hosted on Supabase; the application runs on Vercel; anime metadata,
          schedules, and studio/character info are fetched from AniList. English dub availability
          data is sourced from MyDubList (CC BY 4.0), and no user personal data is sent to it.
          Animyx uses no third-party advertising or behavioral tracking scripts.
        </p>
        <p>
          <strong className="text-text">Your rights:</strong> You can export your library and
          follows (JSON or CSV), delete your library data, or permanently delete your account
          and uploaded avatar files anytime from{' '}
          <Link href="/profile?tab=settings" className="text-accent hover:underline">
            Profile → Settings
          </Link>
          .
        </p>
        <p>
          For privacy questions or data requests, contact{' '}
          <a
            href={`mailto:${contactEmail}`}
            className="break-all text-text underline-offset-4 hover:underline sm:break-normal"
          >
            {contactEmail}
          </a>
          .
        </p>
      </div>
    </div>
  );
}
