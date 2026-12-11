import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Contact',
};

export default function ContactPage() {
  const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();

  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <h1 className="font-heading text-2xl font-bold text-text">Contact</h1>
      <p className="text-sm leading-relaxed text-muted">
        Animyx is a free hobby anime tracking project. If you have feedback, bug reports, or data
        requests, you can reach out through the project repository
        {contactEmail ? ' or by email below.' : '.'}
      </p>
      {contactEmail && (
        <p className="text-sm text-text">
          Email:{' '}
          <a
            href={`mailto:${contactEmail}`}
            className="font-medium text-accent underline-offset-4 hover:underline"
          >
            {contactEmail}
          </a>
        </p>
      )}
    </div>
  );
}
