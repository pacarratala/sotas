import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { Loader2, Search, Download, UserPlus, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";

interface AdminUser {
  id: string;
  email: string | null;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  plan: string;
  plan_expires_at: string | null;
  plan_source: string | null;
  status: "active" | "suspended" | "deleted";
  roles: string[];
  task_count: number;
}

function relativeTime(iso: string | null): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.floor(mo / 12)}y ago`;
}

function planBadge(plan: string) {
  const map: Record<string, string> = {
    free: "bg-neutral-800 text-neutral-400 border-neutral-700",
    pro_monthly: "bg-primary/15 text-primary border-primary/30",
    pro_annual: "bg-primary/15 text-primary border-primary/30",
    pro_lifetime: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    team_monthly: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    team_annual: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  };
  const cls = map[plan] ?? map.free;
  return <span className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border font-mono ${cls}`}>{plan}</span>;
}

function statusBadge(status: string) {
  const map: Record<string, string> = {
    active: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    suspended: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    deleted: "bg-red-500/15 text-red-300 border-red-500/30",
  };
  return <span className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${map[status] ?? map.active}`}>{status}</span>;
}

export default function AdminUsers() {
  const { callAction } = useAdminAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [planFilter, setPlanFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [createdWithin, setCreatedWithin] = useState("all");
  const [sort, setSort] = useState("created_desc");
  const [page, setPage] = useState(1);
  const perPage = 25;

  const [showCreate, setShowCreate] = useState(false);
  const [showExport, setShowExport] = useState(false);

  const load = () => {
    setLoading(true);
    callAction<{ users: AdminUser[]; total: number }>("user_list", {
      search, plan: planFilter, status: statusFilter,
      created_within: createdWithin, sort, page, per_page: perPage,
    }).then((d) => { setUsers(d.users); setTotal(d.total); setLoading(false); })
      .catch((e) => { toast.error(e.message); setLoading(false); });
  };

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [search, planFilter, statusFilter, createdWithin, sort, page]);

  const pages = Math.max(1, Math.ceil(total / perPage));

  return (
    <div className="max-w-7xl">
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight mb-1">Users</h1>
          <p className="text-sm text-neutral-400">Manage user accounts, plans, and roles. All destructive actions require password re-entry.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowExport(true)} className="inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded border border-neutral-800 hover:border-neutral-600">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button onClick={() => setShowCreate(true)} className="inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded bg-primary text-primary-foreground hover:bg-primary/90">
            <UserPlus className="h-3.5 w-3.5" /> Create user
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-3 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-500" />
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search by email…"
            className="w-full h-8 pl-7 pr-2 rounded bg-neutral-950 border border-neutral-800 text-sm focus:border-neutral-600 outline-none" />
        </div>
        <select value={planFilter} onChange={(e) => { setPlanFilter(e.target.value); setPage(1); }}
          className="h-8 rounded bg-neutral-950 border border-neutral-800 text-[12px] px-2">
          <option value="all">All plans</option>
          <option value="free">Free</option>
          <option value="pro">Pro (any)</option>
          <option value="team">Team (any)</option>
          <option value="lifetime">Lifetime</option>
        </select>
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="h-8 rounded bg-neutral-950 border border-neutral-800 text-[12px] px-2">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="deleted">Deleted</option>
        </select>
        <select value={createdWithin} onChange={(e) => { setCreatedWithin(e.target.value); setPage(1); }}
          className="h-8 rounded bg-neutral-950 border border-neutral-800 text-[12px] px-2">
          <option value="all">Anytime</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)}
          className="h-8 rounded bg-neutral-950 border border-neutral-800 text-[12px] px-2">
          <option value="created_desc">Newest first</option>
          <option value="created_asc">Oldest first</option>
          <option value="last_activity_desc">Last activity</option>
          <option value="plan">Plan</option>
        </select>
      </div>

      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin text-neutral-500" />
      ) : (
        <div className="rounded-md border border-neutral-800 overflow-hidden">
          <table className="w-full text-[13px]">
            <thead className="bg-neutral-900 text-[11px] uppercase tracking-wider text-neutral-500">
              <tr>
                <th className="text-left px-3 py-2 font-medium">User</th>
                <th className="text-left px-3 py-2 font-medium">Plan</th>
                <th className="text-left px-3 py-2 font-medium">Signed up</th>
                <th className="text-left px-3 py-2 font-medium">Last active</th>
                <th className="text-right px-3 py-2 font-medium">Tasks</th>
                <th className="text-left px-3 py-2 font-medium">Status</th>
                <th className="text-right px-3 py-2 font-medium w-12"></th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 && (
                <tr><td colSpan={7} className="px-3 py-12 text-center text-neutral-500 text-sm">No users match the filters.</td></tr>
              )}
              {users.map((u) => (
                <tr key={u.id} className="border-t border-neutral-800 hover:bg-neutral-900/50">
                  <td className="px-3 py-2">
                    <Link to={`/admin/users/${u.id}`} className="flex items-center gap-2 hover:text-white">
                      <div className="h-7 w-7 rounded-full bg-neutral-800 flex items-center justify-center text-[11px] font-medium text-neutral-300 shrink-0">
                        {u.avatar_url ? <img src={u.avatar_url} alt="" className="h-7 w-7 rounded-full object-cover" /> : (u.display_name?.[0] ?? u.email?.[0] ?? "?").toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium truncate">{u.display_name ?? "—"}</div>
                        <div className="text-[11px] text-neutral-500 font-mono truncate">{u.email}</div>
                      </div>
                      {u.roles.includes("super_admin") && <span className="text-[9px] uppercase tracking-wider px-1 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/30">super</span>}
                      {!u.roles.includes("super_admin") && u.roles.includes("admin") && <span className="text-[9px] uppercase tracking-wider px-1 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">admin</span>}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{planBadge(u.plan)}</td>
                  <td className="px-3 py-2 text-neutral-400 font-mono text-[11px]">{u.created_at?.slice(0, 10)}</td>
                  <td className="px-3 py-2 text-neutral-400 text-[12px]">{relativeTime(u.last_sign_in_at)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-neutral-300">{u.task_count}</td>
                  <td className="px-3 py-2">{statusBadge(u.status)}</td>
                  <td className="px-3 py-2 text-right">
                    <Link to={`/admin/users/${u.id}`} className="text-neutral-500 hover:text-white inline-block p-1">
                      <MoreHorizontal className="h-4 w-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between mt-3 text-[12px] text-neutral-400">
          <div>{total} users · page {page} of {pages}</div>
          <div className="flex gap-1">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}
              className="px-2 py-1 rounded border border-neutral-800 disabled:opacity-40 hover:border-neutral-600">Prev</button>
            <button disabled={page >= pages} onClick={() => setPage((p) => p + 1)}
              className="px-2 py-1 rounded border border-neutral-800 disabled:opacity-40 hover:border-neutral-600">Next</button>
          </div>
        </div>
      )}

      {showCreate && <CreateUserModal onClose={() => setShowCreate(false)} onCreated={load} callAction={callAction} />}
      {showExport && <ExportCsvModal onClose={() => setShowExport(false)} callAction={callAction} />}
    </div>
  );
}

function CreateUserModal({ onClose, onCreated, callAction }: { onClose: () => void; onCreated: () => void; callAction: ReturnType<typeof useAdminAuth>["callAction"] }) {
  const [email, setEmail] = useState("");
  const [plan, setPlan] = useState("free");
  const [pwd, setPwd] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ email: string; temp_password: string } | null>(null);

  const submit = async () => {
    setBusy(true);
    try {
      const r = await callAction<{ user_id: string; temp_password: string; email: string }>("user_create", { email, plan }, pwd);
      setResult({ email: r.email, temp_password: r.temp_password });
      onCreated();
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="w-full max-w-sm rounded-md border border-neutral-800 bg-neutral-900 p-5">
        {result ? (
          <>
            <h2 className="text-sm font-semibold mb-2">User created</h2>
            <p className="text-xs text-neutral-400 mb-3">Copy and share this temporary password securely. The user must reset it on first login.</p>
            <div className="space-y-2 text-[12px]">
              <div><div className="text-[10px] uppercase text-neutral-500 mb-0.5">Email</div><div className="font-mono">{result.email}</div></div>
              <div>
                <div className="text-[10px] uppercase text-neutral-500 mb-0.5">Temporary password</div>
                <div className="flex gap-2 items-center">
                  <code className="flex-1 bg-neutral-950 border border-neutral-800 rounded px-2 py-1 font-mono">{result.temp_password}</code>
                  <button onClick={() => { navigator.clipboard.writeText(result.temp_password); toast.success("Copied"); }}
                    className="text-[11px] px-2 py-1 rounded border border-neutral-800 hover:border-neutral-600">Copy</button>
                </div>
              </div>
            </div>
            <div className="flex justify-end mt-4">
              <button onClick={onClose} className="text-[12px] px-3 py-1.5 rounded bg-primary text-primary-foreground hover:bg-primary/90">Done</button>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-sm font-semibold mb-3">Create user</h2>
            <label className="block text-[10px] uppercase tracking-wider text-neutral-500 mb-1">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm mb-3" />
            <label className="block text-[10px] uppercase tracking-wider text-neutral-500 mb-1">Initial plan</label>
            <select value={plan} onChange={(e) => setPlan(e.target.value)}
              className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm mb-3">
              <option value="free">Free</option>
              <option value="pro_monthly">Pro monthly</option>
              <option value="pro_annual">Pro annual</option>
              <option value="pro_lifetime">Pro lifetime</option>
              <option value="team_monthly">Team monthly</option>
              <option value="team_annual">Team annual</option>
            </select>
            <label className="block text-[10px] uppercase tracking-wider text-neutral-500 mb-1">Your password</label>
            <input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)}
              className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm" />
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={onClose} className="text-[12px] px-3 py-1.5 rounded text-neutral-400 hover:text-neutral-200">Cancel</button>
              <button onClick={submit} disabled={!email || !pwd || busy}
                className="text-[12px] px-3 py-1.5 rounded bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60 inline-flex items-center gap-1.5">
                {busy && <Loader2 className="h-3 w-3 animate-spin" />} Create
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ExportCsvModal({ onClose, callAction }: { onClose: () => void; callAction: ReturnType<typeof useAdminAuth>["callAction"] }) {
  const [pwd, setPwd] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      const r = await callAction<{ csv: string; count: number }>("user_export_csv", {}, pwd);
      const blob = new Blob([r.csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `sotas-users-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${r.count} users`);
      onClose();
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="w-full max-w-sm rounded-md border border-neutral-800 bg-neutral-900 p-5">
        <h2 className="text-sm font-semibold mb-3">Export all users to CSV</h2>
        <p className="text-xs text-neutral-400 mb-3">This action is logged. Confirm with your password.</p>
        <input type="password" autoFocus value={pwd} onChange={(e) => setPwd(e.target.value)}
          placeholder="Your password"
          className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm" />
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="text-[12px] px-3 py-1.5 rounded text-neutral-400 hover:text-neutral-200">Cancel</button>
          <button onClick={submit} disabled={!pwd || busy}
            className="text-[12px] px-3 py-1.5 rounded bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60 inline-flex items-center gap-1.5">
            {busy && <Loader2 className="h-3 w-3 animate-spin" />} Export
          </button>
        </div>
      </div>
    </div>
  );
}
