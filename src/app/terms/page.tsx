import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of Service',
};

export default function TermsPage() {
  const contactEmail =
    process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || 'nayakpriyansu385@gmail.com';

  return (
    <div className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <h1 className="font-heading text-2xl font-bold text-text">Terms of Service</h1>
      <p className="text-xs text-muted">Last updated: December 2026</p>

      <div className="space-y-3 text-sm leading-relaxed text-muted">
        <p>
          Animyx is a free personal anime tracking and discovery service operated by{' '}
          <span className="text-text">priyansu</span>. Anime metadata, airing
          schedules, character birthdays, and studio/creator records are sourced from AniList.
          Animyx does not host, upload, or stream any video content.
        </p>
        <p>
          The service is provided &ldquo;as is&rdquo; without uptime or data-retention guarantees.
          You are responsible for keeping backups of your library (via Profile → Settings → Export)
          and for any content you store in your personal notes, tags, or uploaded avatar.
        </p>
        <p>
          You agree not to abuse, scrape, or automate high-volume requests against Animyx or its
          upstream providers (AniList, Supabase, and Telegram). Accounts that abuse the service may
          be suspended or removed.
        </p>
        <p>
          Questions about these terms? Reach out at{' '}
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
