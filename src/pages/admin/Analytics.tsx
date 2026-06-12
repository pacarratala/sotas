import { useEffect, useState } from "react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { Loader2 } from "lucide-react";

export default function AdminAnalytics() {
  const { callAction } = useAdminAuth();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => { callAction("stats").then((s) => { setStats(s); setLoading(false); }).catch(() => setLoading(false)); }, [callAction]);
  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-semibold tracking-tight mb-1">Analytics</h1>
      <p className="text-sm text-neutral-400 mb-6">Minimal product metrics. Expand once events pipeline is in place.</p>
      {loading ? <Loader2 className="h-4 w-4 animate-spin text-neutral-500" /> : (
        <pre className="rounded-md border border-neutral-800 bg-neutral-900 p-4 text-xs font-mono overflow-auto">
{JSON.stringify(stats, null, 2)}
        </pre>
      )}
    </div>
  );
}
