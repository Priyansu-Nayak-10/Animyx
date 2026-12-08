// TODO: Review Privacy Policy wording before launch.
export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <h1 className="font-heading text-2xl font-bold text-text">Privacy Policy</h1>
      <p className="text-sm leading-relaxed text-muted">
        Animyx stores only the account details, library entries, wishlist items, and custom lists
        you choose to save. Authentication and database storage are powered by Supabase.
      </p>
      <p className="text-sm leading-relaxed text-muted">
        You can export your data or permanently delete your account and tracking history anytime from
        Settings.
      </p>
    </div>
  );
}
