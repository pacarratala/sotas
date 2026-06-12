export default function AdminSubscriptions() {
  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-semibold tracking-tight mb-1">Subscriptions</h1>
      <p className="text-sm text-neutral-400 mb-6">Stripe integration not yet connected.</p>
      <div className="rounded-md border border-dashed border-neutral-800 bg-neutral-900/40 p-8 text-center text-sm text-neutral-500">
        Connect Stripe to manage paying customers, invoices, and refunds from here.
      </div>
    </div>
  );
}
