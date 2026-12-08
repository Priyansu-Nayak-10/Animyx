// TODO: Review Terms of Service wording before launch.
export default function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <h1 className="font-heading text-2xl font-bold text-text">Terms of Service</h1>
      <p className="text-sm leading-relaxed text-muted">
        Animyx is a free personal anime tracking and discovery tool. Anime metadata is sourced from
        AniList, and Animyx does not host or stream any video content.
      </p>
      <p className="text-sm leading-relaxed text-muted">
        By using Animyx, you agree to use the service responsibly and respect third-party data and
        RSS source terms.
      </p>
    </div>
  );
}
