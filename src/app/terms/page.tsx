export default function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <h1 className="font-heading text-2xl font-bold text-text">Terms of Service</h1>
      <p className="text-sm leading-relaxed text-muted">
        Animyx is a free personal hobby project for tracking and discovering anime. Anime metadata
        is provided by AniList, and news headlines link to external RSS publishers. Animyx does
        not host, upload, or stream any video content.
      </p>
      <p className="text-sm leading-relaxed text-muted">
        The service is provided as-is without uptime guarantees. By using Animyx, you agree to use
        it responsibly and not abuse or automate requests against the site or its upstream data
        sources.
      </p>
    </div>
  );
}
