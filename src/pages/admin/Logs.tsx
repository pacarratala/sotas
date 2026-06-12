import { useEffect, useState } from "react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { Loader2 } from "lucide-react";

interface LogRow {
  id: string; actor_id: string; action: string;
  target_type: string | null; target_id: string | null;
  metadata: any; ip: string | null; user_agent: string | null;
  created_at: string;
}

export default function AdminLogs() {
  const { callAction } = useAdminAuth();
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { callAction<{ logs: LogRow[] }>("list_logs").then((d) => { setLogs(d.logs); setLoading(false); }).catch(() => setLoading(false)); }, [callAction]);
  return (
    <div className="max-w-6xl">
      <h1 className="text-xl font-semibold tracking-tight mb-1">Admin Logs</h1>
      <p className="text-sm text-neutral-400 mb-6">Read-only audit trail of every admin action.</p>
      {loading ? <Loader2 className="h-4 w-4 animate-spin text-neutral-500" /> : (
        <div className="rounded-md border border-neutral-800 overflow-hidden">
          <table className="w-full text-[12px]">
            <thead className="bg-neutral-900 text-[10px] uppercase tracking-wider text-neutral-500">
              <tr>
                <th className="text-left px-3 py-2">When</th>
                <th className="text-left px-3 py-2">Actor</th>
                <th className="text-left px-3 py-2">Action</th>
                <th className="text-left px-3 py-2">Target</th>
                <th className="text-left px-3 py-2">IP</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-t border-neutral-800 hover:bg-neutral-900/50 font-mono">
                  <td className="px-3 py-1.5 text-neutral-400">{new Date(l.created_at).toISOString().replace("T", " ").slice(0, 19)}</td>
                  <td className="px-3 py-1.5 text-[10px] text-neutral-500">{l.actor_id?.slice(0, 8)}</td>
                  <td className="px-3 py-1.5">{l.action}</td>
                  <td className="px-3 py-1.5 text-neutral-400">{l.target_type ? `${l.target_type}:${l.target_id?.slice(0, 8)}` : "—"}</td>
                  <td className="px-3 py-1.5 text-neutral-500">{l.ip ?? "—"}</td>
                </tr>
              ))}
              {logs.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-neutral-500">No activity yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
