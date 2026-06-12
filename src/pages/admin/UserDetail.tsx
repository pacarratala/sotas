import { useEffect, useState, useCallback } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { Loader2, ArrowLeft, LogIn, KeyRound, ShieldOff, Trash2, Award, Undo2, RotateCcw, Download, UserX, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { startImpersonation } from "@/hooks/useImpersonation";

type AdminFn = ReturnType<typeof useAdminAuth>["callAction"];

interface Detail {
  user: {
    id: string; email: string | null; display_name: string | null; avatar_url: string | null;
    created_at: string; last_sign_in_at: string | null; last_sign_in_ip: string | null;
    email_confirmed_at: string | null; providers: string[];
    plan: string; plan_expires_at: string | null; plan_source: string | null;
    suspended_at: string | null; suspended_reason: string | null;
    anonymized_at: string | null; deleted_at: string | null;
    onboarded_at: string | null; tour_completed_at: string | null;
    roles: string[];
  };
  stats: {
    tasks_created: number; tasks_completed: number; notes: number; projects: number;
    voice_notes: number; focus_sessions: number; engagement_rate: number; days_since_signup: number;
  };
  last_redemption: any | null;
  recent_admin_logs: Array<{ id: string; action: string; actor_id: string; metadata: any; created_at: string }>;
}

export default function AdminUserDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { callAction, roles } = useAdminAuth();
  const isSuper = roles.includes("super_admin");
  const [data, setData] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<null | { kind: string; title: string; danger?: boolean; extra?: any }>(null);

  const load = useCallback(() => {
    if (!id) return;
    setLoading(true);
    callAction<Detail>("user_get", { user_id: id })
      .then((d) => { setData(d); setLoading(false); })
      .catch((e) => { toast.error(e.message); setLoading(false); });
  }, [id, callAction]);

  useEffect(() => { load(); }, [load]);

  if (loading || !data) {
    return <div className="max-w-5xl"><Loader2 className="h-4 w-4 animate-spin text-neutral-500" /></div>;
  }

  const u = data.user;
  const isDeleted = !!u.deleted_at;
  const isAnonymized = !!u.anonymized_at;
  const isSuspended = !!u.suspended_at;
  const isTargetSuperAdmin = u.roles.includes("super_admin");
  const isTargetAdmin = u.roles.includes("admin") || isTargetSuperAdmin;
  // Admin-but-not-super cannot mutate super admins
  const canMutate = !isTargetSuperAdmin || isSuper;

  return (
    <div className="max-w-5xl">
      <Link to="/admin/users" className="inline-flex items-center gap-1 text-[12px] text-neutral-400 hover:text-white mb-4">
        <ArrowLeft className="h-3 w-3" /> Back to users
      </Link>

      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-full bg-neutral-800 flex items-center justify-center text-lg font-medium text-neutral-300">
            {u.avatar_url ? <img src={u.avatar_url} alt="" className="h-14 w-14 rounded-full object-cover" /> : (u.display_name?.[0] ?? u.email?.[0] ?? "?").toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-xl font-semibold tracking-tight">{u.display_name ?? "—"}</h1>
              {isTargetSuperAdmin && <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/30">super admin</span>}
              {!isTargetSuperAdmin && u.roles.includes("admin") && <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">admin</span>}
            </div>
            <div className="text-sm text-neutral-400 font-mono">{u.email}</div>
            <div className="flex gap-1.5 mt-2">
              <PlanBadge plan={u.plan} />
              <StatusBadge status={isDeleted ? "deleted" : isAnonymized ? "anonymized" : isSuspended ? "suspended" : "active"} />
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setModal({ kind: "impersonate", title: "Log in as this user" })}
            disabled={!canMutate || isDeleted || isAnonymized}
            className="inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded bg-amber-500/90 text-white hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed">
            <LogIn className="h-3.5 w-3.5" /> Login as this user
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        {/* Account info */}
        <Card title="Account">
          <Row label="Email" value={<span className="font-mono text-[12px]">{u.email}</span>} />
          <Row label="Verified" value={u.email_confirmed_at ? "Yes" : "No"} />
          <Row label="Auth methods" value={<span className="font-mono text-[11px]">{u.providers.join(", ")}</span>} />
          <Row label="Signed up" value={<span className="font-mono text-[11px]">{u.created_at.slice(0, 19).replace("T", " ")}</span>} />
          <Row label="Last login" value={<span className="font-mono text-[11px]">{u.last_sign_in_at?.slice(0, 19).replace("T", " ") ?? "—"}</span>} />
          {u.last_sign_in_ip && <Row label="Last IP" value={<span className="font-mono text-[11px]">{u.last_sign_in_ip}</span>} />}
        </Card>

        {/* Plan */}
        <Card title="Plan & subscription">
          <Row label="Current" value={<PlanBadge plan={u.plan} />} />
          {u.plan_expires_at && <Row label="Expires" value={<span className="font-mono text-[11px]">{u.plan_expires_at.slice(0, 10)}</span>} />}
          <Row label="Source" value={<span className="text-[11px]">{u.plan_source ?? "—"}</span>} />
          {data.last_redemption && (
            <Row label="Pro key" value={<Link to="/admin/pro-keys" className="text-[11px] text-primary hover:underline font-mono">{data.last_redemption.pro_key_id?.slice(0, 8)}…</Link>} />
          )}
          <div className="flex gap-1.5 mt-3 flex-wrap">
            <button disabled={!canMutate} onClick={() => setModal({ kind: "grant_pro", title: "Grant Pro plan" })}
              className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border border-neutral-800 hover:border-primary/50 hover:text-primary disabled:opacity-40">
              <Award className="h-3 w-3" /> Grant Pro
            </button>
            {u.plan !== "free" && (
              <button disabled={!canMutate} onClick={() => setModal({ kind: "revert_free", title: "Revert to Free", danger: true })}
                className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border border-neutral-800 hover:border-red-500/50 hover:text-red-300 disabled:opacity-40">
                <Undo2 className="h-3 w-3" /> Revert to Free
              </button>
            )}
          </div>
        </Card>

        {/* Usage stats */}
        <Card title="Usage">
          <Row label="Tasks created" value={data.stats.tasks_created} />
          <Row label="Tasks completed" value={data.stats.tasks_completed} />
          <Row label="Notes" value={data.stats.notes} />
          <Row label="Projects" value={data.stats.projects} />
          <Row label="Voice notes" value={data.stats.voice_notes} />
          <Row label="Focus sessions" value={data.stats.focus_sessions} />
          <Row label="Engagement" value={`${data.stats.engagement_rate}% (${data.stats.days_since_signup}d)`} />
        </Card>
      </div>

      {/* Recent activity */}
      <Card title="Recent admin activity on this account" className="mb-6">
        {data.recent_admin_logs.length === 0 ? (
          <p className="text-xs text-neutral-500">No admin activity logged yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {data.recent_admin_logs.map((log) => (
              <li key={log.id} className="flex items-baseline gap-3 text-[12px]">
                <span className="font-mono text-[10px] text-neutral-500 w-32 shrink-0">{log.created_at.slice(0, 19).replace("T", " ")}</span>
                <span className="font-mono text-neutral-300">{log.action}</span>
                {log.metadata && Object.keys(log.metadata).length > 0 && (
                  <span className="text-[11px] text-neutral-500 truncate">{JSON.stringify(log.metadata)}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Admin actions */}
      <Card title="Admin actions">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          <ActionBtn icon={KeyRound} label="Send password reset" disabled={!canMutate} onClick={() => setModal({ kind: "password_reset", title: "Send password reset" })} />
          <ActionBtn icon={RotateCcw} label="Reset onboarding" disabled={!canMutate} onClick={() => setModal({ kind: "reset_onboarding", title: "Reset onboarding" })} />
          {!isSuspended ? (
            <ActionBtn icon={ShieldOff} label="Suspend account" disabled={!canMutate} danger onClick={() => setModal({ kind: "suspend", title: "Suspend account", danger: true })} />
          ) : (
            <ActionBtn icon={ShieldCheck} label="Unsuspend account" disabled={!canMutate} onClick={() => setModal({ kind: "unsuspend", title: "Unsuspend account" })} />
          )}
          {isSuper && !isTargetAdmin && (
            <ActionBtn icon={ShieldCheck} label="Promote to admin" onClick={() => setModal({ kind: "promote_admin", title: "Promote to admin" })} />
          )}
          {isSuper && u.roles.includes("admin") && !isTargetSuperAdmin && (
            <ActionBtn icon={ShieldOff} label="Demote admin" danger onClick={() => setModal({ kind: "demote_admin", title: "Demote admin", danger: true })} />
          )}
          <ActionBtn icon={Download} label="Export user data (GDPR)" disabled={!canMutate} onClick={() => setModal({ kind: "export_data", title: "Export user data" })} />
          <ActionBtn icon={UserX} label="Anonymize user" disabled={!canMutate || isAnonymized} danger onClick={() => setModal({ kind: "anonymize", title: "Anonymize user", danger: true })} />
          <ActionBtn icon={Trash2} label="Delete account" disabled={!canMutate || isDeleted} danger onClick={() => setModal({ kind: "delete", title: "Delete account permanently", danger: true })} />
        </div>
      </Card>

      {modal && (
        <ActionModal
          target={u}
          modal={modal}
          callAction={callAction}
          onClose={() => setModal(null)}
          onDone={() => { setModal(null); load(); }}
          onDeleted={() => navigate("/admin/users")}
          onImpersonated={() => { setModal(null); navigate("/inbox"); }}
        />
      )}
    </div>
  );
}

function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-md border border-neutral-800 bg-neutral-950/40 p-4 ${className}`}>
      <h2 className="text-[10px] uppercase tracking-wider text-neutral-500 mb-3">{title}</h2>
      {children}
    </div>
  );
}
function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between items-center py-1 text-[12px]">
      <span className="text-neutral-500">{label}</span>
      <span className="text-neutral-200">{value}</span>
    </div>
  );
}
function ActionBtn({ icon: Icon, label, onClick, disabled, danger }: { icon: any; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled}
      className={`inline-flex items-center gap-1.5 text-[12px] px-2.5 py-2 rounded border border-neutral-800 text-left hover:border-neutral-600 disabled:opacity-40 disabled:cursor-not-allowed ${danger ? "hover:border-red-500/50 hover:text-red-300" : ""}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{label}</span>
    </button>
  );
}

function PlanBadge({ plan }: { plan: string }) {
  const map: Record<string, string> = {
    free: "bg-neutral-800 text-neutral-400 border-neutral-700",
    pro_monthly: "bg-primary/15 text-primary border-primary/30",
    pro_annual: "bg-primary/15 text-primary border-primary/30",
    pro_lifetime: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    team_monthly: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    team_annual: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  };
  return <span className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border font-mono ${map[plan] ?? map.free}`}>{plan}</span>;
}
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    active: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    suspended: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    deleted: "bg-red-500/15 text-red-300 border-red-500/30",
    anonymized: "bg-neutral-700 text-neutral-300 border-neutral-600",
  };
  return <span className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${map[status] ?? map.active}`}>{status}</span>;
}

function ActionModal({ target, modal, callAction, onClose, onDone, onDeleted, onImpersonated }: {
  target: Detail["user"]; modal: { kind: string; title: string; danger?: boolean };
  callAction: AdminFn; onClose: () => void; onDone: () => void; onDeleted: () => void; onImpersonated: () => void;
}) {
  const [pwd, setPwd] = useState("");
  const [reason, setReason] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [plan, setPlan] = useState("pro_monthly");
  const [duration, setDuration] = useState<string>("30");
  const [busy, setBusy] = useState(false);

  const needsPassword = !["unsuspend", "promote_admin", "demote_admin", "password_reset", "reset_onboarding"].includes(modal.kind);

  const submit = async () => {
    setBusy(true);
    try {
      switch (modal.kind) {
        case "impersonate": {
          const r = await callAction<{ session: { id: string; expires_at: string; target_user_id: string } }>("impersonate_start", { user_id: target.id }, pwd);
          startImpersonation({ id: r.session.id, target_user_id: target.id, target_email: target.email ?? "", target_name: target.display_name ?? target.email ?? "User", expires_at: r.session.expires_at });
          toast.success("Impersonation started — 30 min");
          onImpersonated();
          return;
        }
        case "grant_pro":
          await callAction("user_grant_pro", { user_id: target.id, plan, duration_days: plan === "pro_lifetime" ? null : Number(duration) }, pwd);
          toast.success("Pro granted"); break;
        case "revert_free":
          await callAction("user_revert_free", { user_id: target.id }, pwd);
          toast.success("Reverted to Free"); break;
        case "suspend":
          await callAction("user_suspend", { user_id: target.id, reason }, pwd);
          toast.success("Account suspended"); break;
        case "unsuspend":
          await callAction("user_unsuspend", { user_id: target.id });
          toast.success("Account unsuspended"); break;
        case "delete":
          if (confirmEmail !== target.email) { toast.error("Email confirmation does not match"); setBusy(false); return; }
          if (!reason.trim()) { toast.error("Reason is required"); setBusy(false); return; }
          await callAction("user_delete", { user_id: target.id, reason }, pwd);
          toast.success("Account deleted"); onDeleted(); return;
        case "anonymize":
          await callAction("user_anonymize", { user_id: target.id }, pwd);
          toast.success("User anonymized"); break;
        case "promote_admin":
          await callAction("user_promote_admin", { user_id: target.id });
          toast.success("Promoted to admin"); break;
        case "demote_admin":
          await callAction("user_demote_admin", { user_id: target.id });
          toast.success("Admin demoted"); break;
        case "password_reset": {
          const r = await callAction<{ recovery_link: string | null; reason?: string }>("user_send_password_reset", { user_id: target.id });
          if (r.recovery_link) {
            await navigator.clipboard.writeText(r.recovery_link);
            toast.success("Recovery link copied to clipboard");
          } else toast.success("Password reset triggered");
          break;
        }
        case "reset_onboarding":
          await callAction("user_reset_onboarding", { user_id: target.id });
          toast.success("Onboarding reset"); break;
        case "export_data": {
          const r = await callAction<{ export: any }>("user_export_data", { user_id: target.id }, pwd);
          const blob = new Blob([JSON.stringify(r.export, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url; a.download = `sotas-user-${target.id}.json`; a.click();
          URL.revokeObjectURL(url);
          toast.success("Export downloaded");
          break;
        }
      }
      onDone();
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="w-full max-w-md rounded-md border border-neutral-800 bg-neutral-900 p-5">
        <h2 className="text-sm font-semibold mb-2">{modal.title}</h2>
        <p className="text-xs text-neutral-400 mb-3">
          Target: <span className="font-mono">{target.email}</span>
        </p>

        {modal.kind === "grant_pro" && (
          <>
            <label className="block text-[10px] uppercase text-neutral-500 mb-1">Plan</label>
            <select value={plan} onChange={(e) => setPlan(e.target.value)} className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm mb-3">
              <option value="pro_monthly">Pro monthly</option>
              <option value="pro_annual">Pro annual</option>
              <option value="pro_lifetime">Pro lifetime</option>
              <option value="team_monthly">Team monthly</option>
              <option value="team_annual">Team annual</option>
            </select>
            {plan !== "pro_lifetime" && (
              <>
                <label className="block text-[10px] uppercase text-neutral-500 mb-1">Duration (days)</label>
                <input type="number" value={duration} onChange={(e) => setDuration(e.target.value)}
                  className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm mb-3" />
              </>
            )}
          </>
        )}

        {modal.kind === "suspend" && (
          <>
            <label className="block text-[10px] uppercase text-neutral-500 mb-1">Reason (optional)</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)}
              className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm mb-3" />
          </>
        )}

        {modal.kind === "delete" && (
          <>
            <div className="text-[11px] text-red-300 bg-red-500/10 border border-red-500/30 rounded p-2 mb-3">
              This permanently deletes the user account and all their data. This cannot be undone.
            </div>
            <label className="block text-[10px] uppercase text-neutral-500 mb-1">Reason</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)}
              className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm mb-3" />
            <label className="block text-[10px] uppercase text-neutral-500 mb-1">Type the user's email to confirm</label>
            <input value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder={target.email ?? ""}
              className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm mb-3 font-mono" />
          </>
        )}

        {modal.kind === "anonymize" && (
          <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded p-2 mb-3">
            The user's email becomes <code>anon+{target.id.slice(0, 6)}…@deleted.local</code> and their display name is wiped. Aggregated data is kept.
          </div>
        )}

        {modal.kind === "impersonate" && (
          <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded p-2 mb-3">
            You'll act as this user for up to 30 minutes. A red banner will remain visible. The user is notified.
          </div>
        )}

        {needsPassword && (
          <>
            <label className="block text-[10px] uppercase text-neutral-500 mb-1">Your password</label>
            <input type="password" autoFocus value={pwd} onChange={(e) => setPwd(e.target.value)}
              className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm" />
          </>
        )}

        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="text-[12px] px-3 py-1.5 rounded text-neutral-400 hover:text-neutral-200">Cancel</button>
          <button onClick={submit} disabled={busy || (needsPassword && !pwd)}
            className={`text-[12px] px-3 py-1.5 rounded text-white disabled:opacity-60 inline-flex items-center gap-1.5 ${modal.danger ? "bg-red-500/90 hover:bg-red-500" : "bg-primary hover:bg-primary/90"}`}>
            {busy && <Loader2 className="h-3 w-3 animate-spin" />} Confirm
          </button>
        </div>
      </div>
    </div>
  );
}
