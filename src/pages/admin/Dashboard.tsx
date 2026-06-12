import { useEffect, useState } from "react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { Users, ListChecks, UsersRound, Shield, Loader2, KeyRound, Sparkles, Crown, Percent } from "lucide-react";

interface Stats {
  users?: number; tasks?: number; teams?: number; admins?: number;
  keys_total?: number; keys_week?: number;
  redeemed_total?: number; redeemed_week?: number;
  pro_users?: number; redemption_rate?: number;
}

export default function AdminDashboard() {
  const { callAction } = useAdminAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    callAction<Stats>("stats").then((s) => { setStats(s); setLoading(false); }).catch(() => setLoading(false));
  }, [callAction]);

  const platformCards = [
    { label: "Users", value: stats?.users ?? "—", icon: Users },
    { label: "Tasks", value: stats?.tasks ?? "—", icon: ListChecks },
    { label: "Teams", value: stats?.teams ?? "—", icon: UsersRound },
    { label: "Admins", value: stats?.admins ?? "—", icon: Shield },
  ];

  const proCards = [
    { label: "Pro keys created", value: stats?.keys_total ?? "—", sub: stats?.keys_week != null ? `+${stats.keys_week} this week` : "", icon: KeyRound },
    { label: "Pro keys redeemed", value: stats?.redeemed_total ?? "—", sub: stats?.redeemed_week != null ? `+${stats.redeemed_week} this week` : "", icon: Sparkles },
    { label: "Pro users", value: stats?.pro_users ?? "—", sub: "active subscriptions", icon: Crown },
    { label: "Redemption rate", value: stats?.redemption_rate != null ? `${stats.redemption_rate}%` : "—", sub: "of keys generated", icon: Percent },
  ];

  return (
    <div className="max-w-5xl">
      <h1 className="text-xl font-semibold tracking-tight mb-1">Dashboard</h1>
      <p className="text-sm text-neutral-400 mb-6">Overview of the Sotas platform.</p>
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin text-neutral-500" />
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
            {platformCards.map((c) => (
              <div key={c.label} className="rounded-md border border-neutral-800 bg-neutral-900 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] uppercase tracking-wider text-neutral-500">{c.label}</span>
                  <c.icon className="h-3.5 w-3.5 text-neutral-500" />
                </div>
                <div className="text-2xl font-mono tabular-nums">{c.value}</div>
              </div>
            ))}
          </div>

          <h2 className="text-xs uppercase tracking-wider text-neutral-500 mb-3">Pro keys</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {proCards.map((c) => (
              <div key={c.label} className="rounded-md border border-neutral-800 bg-neutral-900 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] uppercase tracking-wider text-neutral-500">{c.label}</span>
                  <c.icon className="h-3.5 w-3.5 text-neutral-500" />
                </div>
                <div className="text-2xl font-mono tabular-nums">{c.value}</div>
                {c.sub && <div className="text-[10px] text-neutral-500 mt-1">{c.sub}</div>}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
