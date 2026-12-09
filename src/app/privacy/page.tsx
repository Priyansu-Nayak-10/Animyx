import Link from 'next/link';

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <h1 className="font-heading text-2xl font-bold text-text">Privacy Policy</h1>
      <p className="text-sm leading-relaxed text-muted">
        Animyx is a free hobby anime tracker. We store only the account details, library entries,
        ratings, notes, and custom lists you choose to save. Accounts and database storage are
        powered by Supabase, and the site is hosted on Vercel.
      </p>
      <p className="text-sm leading-relaxed text-muted">
        If you link Telegram for episode or release alerts, your Telegram chat ID is stored solely
        to deliver those notifications. Anime metadata is fetched from AniList. Animyx uses no ads
        and no third-party analytics or tracking scripts.
      </p>
      <p className="text-sm leading-relaxed text-muted">
        You can export your data or permanently delete your account and all saved entries anytime
        from{' '}
        <Link href="/profile?tab=settings" className="text-accent hover:underline">
          Profile → Settings
        </Link>
        .
      </p>
    </div>
  );
}
