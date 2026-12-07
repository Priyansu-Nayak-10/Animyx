export default function SettingsLoading() {
  return (
    <div className="mx-auto max-w-[760px] space-y-6 pb-12 animate-pulse">
      <div>
        <div className="h-8 w-36 rounded-lg bg-elevated" />
        <div className="mt-2 h-4 w-72 rounded-lg bg-surface" />
      </div>

      {Array.from({ length: 5 }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-border bg-surface p-5 sm:p-6 space-y-4"
        >
          <div className="h-5 w-40 rounded-md bg-elevated" />
          <div className="h-4 w-64 rounded-md bg-elevated/70" />
          <div className="h-11 w-full rounded-xl bg-elevated/60" />
        </div>
      ))}
    </div>
  );
}
