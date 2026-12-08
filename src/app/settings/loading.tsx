export default function SettingsLoading() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12 animate-pulse">
      <div>
        <div className="h-8 w-36 rounded-lg bg-elevated" />
        <div className="mt-2 h-4 w-72 rounded-lg bg-card" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <div className="h-5 w-40 rounded-md bg-elevated" />
              <div className="h-11 w-full rounded-xl bg-elevated/60" />
              <div className="h-11 w-full rounded-xl bg-elevated/60" />
            </div>
          ))}
        </div>
        <div className="space-y-6">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <div className="h-5 w-40 rounded-md bg-elevated" />
              <div className="h-11 w-full rounded-xl bg-elevated/60" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
