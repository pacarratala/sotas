export default function AdminSettings() {
  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-semibold tracking-tight mb-1">Settings</h1>
      <p className="text-sm text-neutral-400 mb-6">Global app configuration.</p>
      <div className="rounded-md border border-dashed border-neutral-800 bg-neutral-900/40 p-8 text-center text-sm text-neutral-500">
        Feature flags, maintenance mode and onboarding defaults will land here.
      </div>
    </div>
  );
}
