import { useCallback, useEffect, useMemo, useState } from "react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import {
  Loader2, Copy, Download, MoreHorizontal, Eye, Ban, RotateCcw,
  CalendarPlus, StickyNote, Mail, Plus, Search,
} from "lucide-react";
import { toast } from "sonner";

type PlanType =
  | "pro_monthly" | "pro_annual" | "pro_lifetime"
  | "team_monthly" | "team_annual";

interface ProKey {
  id: string;
  code: string;
  plan_type: PlanType;
  created_at: string;
  created_by: string;
  expires_at: string | null;
  plan_duration_days: number | null;
  max_uses: number;
  current_uses: number;
  label: string | null;
  notes: string | null;
  is_revoked: boolean;
  revoked_at: string | null;
  computed_status: "active" | "redeemed" | "expired" | "revoked";
  redemptions?: { id: string; user_id: string; redeemed_at: string; reverted_at: string | null }[];
}

const PLAN_LABELS: Record<PlanType, string> = {
  pro_monthly: "Pro · Monthly",
  pro_annual: "Pro · Annual",
  pro_lifetime: "Pro · Lifetime",
  team_monthly: "Team · Monthly",
  team_annual: "Team · Annual",
};

const STATUS_STYLES: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  redeemed: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  expired: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  revoked: "bg-red-500/15 text-red-300 border-red-500/30",
};

function maskCode(code: string) {
  // SOTAS-XXXX-XXXX-XXXX → SOTAS-••••-••••-LAST
  const parts = code.split("-");
  if (parts.length !== 4) return code;
  return `SOTAS-••••-••••-${parts[3]}`;
}

function toCSV(rows: ProKey[]): string {
  const header = ["code", "plan_type", "label", "max_uses", "expires_at", "created_at"];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push([
      r.code, r.plan_type,
      r.label ? `"${r.label.replace(/"/g, '""')}"` : "",
      r.max_uses, r.expires_at ?? "", r.created_at,
    ].join(","));
  }
  return lines.join("\n");
}

export default function AdminProKeys() {
  const { callAction } = useAdminAuth();
  const [keys, setKeys] = useState<ProKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [planFilter, setPlanFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [revealedCodes, setRevealedCodes] = useState<Record<string, string>>({});

  // Modals
  const [showGenerate, setShowGenerate] = useState(false);
  const [pendingReveal, setPendingReveal] = useState<ProKey | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<ProKey | null>(null);
  const [pendingExtend, setPendingExtend] = useState<ProKey | null>(null);
  const [pendingNotes, setPendingNotes] = useState<ProKey | null>(null);
  const [pendingEmail, setPendingEmail] = useState<ProKey | null>(null);
  const [generated, setGenerated] = useState<ProKey[] | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    callAction<{ keys: ProKey[] }>("list_pro_keys", {
      status: statusFilter, plan_type: planFilter, search,
    })
      .then((d) => { setKeys(d.keys ?? []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [callAction, statusFilter, planFilter, search]);

  useEffect(load, [load]);

  const handleUnrevoke = async (k: ProKey) => {
    try {
      await callAction("pro_key_unrevoke", { key_id: k.id });
      toast.success("Key restored");
      load();
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <div className="max-w-6xl">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-xl font-semibold tracking-tight">Pro Keys</h1>
        <button
          onClick={() => setShowGenerate(true)}
          className="h-8 px-3 text-[12px] rounded bg-neutral-100 text-neutral-900 hover:bg-white inline-flex items-center gap-1.5"
        >
          <Plus className="h-3.5 w-3.5" /> Generate keys
        </button>
      </div>
      <p className="text-sm text-neutral-400 mb-5">Generate, distribute and manage upgrade codes.</p>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-neutral-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search label or last 4 chars"
            className="h-8 pl-7 pr-2 rounded bg-neutral-950 border border-neutral-800 text-[12px] w-64"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-[12px]">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="redeemed">Redeemed</option>
          <option value="expired">Expired</option>
          <option value="revoked">Revoked</option>
        </select>
        <select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}
          className="h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-[12px]">
          <option value="all">All plans</option>
          {Object.entries(PLAN_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      {loading ? <Loader2 className="h-4 w-4 animate-spin text-neutral-500" /> : (
        <div className="rounded-md border border-neutral-800 overflow-hidden">
          <table className="w-full text-[13px]">
            <thead className="bg-neutral-900 text-[11px] uppercase tracking-wider text-neutral-500">
              <tr>
                <th className="text-left px-3 py-2 font-medium">Code</th>
                <th className="text-left px-3 py-2 font-medium">Plan</th>
                <th className="text-left px-3 py-2 font-medium">Status</th>
                <th className="text-left px-3 py-2 font-medium">Uses</th>
                <th className="text-left px-3 py-2 font-medium">Created</th>
                <th className="text-left px-3 py-2 font-medium">Expires</th>
                <th className="text-left px-3 py-2 font-medium">Label</th>
                <th className="text-right px-3 py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <KeyRow
                  key={k.id}
                  k={k}
                  revealed={revealedCodes[k.id]}
                  onReveal={() => setPendingReveal(k)}
                  onRevoke={() => setPendingRevoke(k)}
                  onUnrevoke={() => handleUnrevoke(k)}
                  onExtend={() => setPendingExtend(k)}
                  onNotes={() => setPendingNotes(k)}
                  onEmail={() => setPendingEmail(k)}
                />
              ))}
              {keys.length === 0 && (
                <tr><td colSpan={8} className="px-3 py-10 text-center text-neutral-500 text-xs">No keys match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showGenerate && (
        <GenerateModal
          onClose={() => setShowGenerate(false)}
          onGenerated={(newKeys) => { setShowGenerate(false); setGenerated(newKeys); load(); }}
          callAction={callAction}
        />
      )}

      {generated && (
        <GeneratedResultModal keys={generated} onClose={() => setGenerated(null)} />
      )}

      {pendingReveal && (
        <RevealModal
          k={pendingReveal}
          onClose={() => setPendingReveal(null)}
          onRevealed={(code) => {
            setRevealedCodes((m) => ({ ...m, [pendingReveal.id]: code }));
            setPendingReveal(null);
            toast.success("Key revealed");
          }}
          callAction={callAction}
        />
      )}

      {pendingRevoke && (
        <RevokeModal
          k={pendingRevoke}
          onClose={() => setPendingRevoke(null)}
          onRevoked={() => { setPendingRevoke(null); load(); }}
          callAction={callAction}
        />
      )}

      {pendingExtend && (
        <ExtendModal
          k={pendingExtend}
          onClose={() => setPendingExtend(null)}
          onDone={() => { setPendingExtend(null); load(); }}
          callAction={callAction}
        />
      )}

      {pendingNotes && (
        <NotesModal
          k={pendingNotes}
          onClose={() => setPendingNotes(null)}
          onDone={() => { setPendingNotes(null); load(); }}
          callAction={callAction}
        />
      )}

      {pendingEmail && (
        <EmailModal
          k={pendingEmail}
          onClose={() => setPendingEmail(null)}
          onDone={() => setPendingEmail(null)}
          callAction={callAction}
        />
      )}
    </div>
  );
}

// ============ Row ============

function KeyRow({ k, revealed, onReveal, onRevoke, onUnrevoke, onExtend, onNotes, onEmail }: {
  k: ProKey;
  revealed: string | undefined;
  onReveal: () => void;
  onRevoke: () => void;
  onUnrevoke: () => void;
  onExtend: () => void;
  onNotes: () => void;
  onEmail: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const display = revealed ?? maskCode(k.code);

  return (
    <tr className="border-t border-neutral-800 hover:bg-neutral-900/50 relative">
      <td className="px-3 py-2 font-mono text-[11px]">
        <span className={revealed ? "text-emerald-300" : ""}>{display}</span>
      </td>
      <td className="px-3 py-2 text-neutral-300 text-[12px]">{PLAN_LABELS[k.plan_type]}</td>
      <td className="px-3 py-2">
        <span className={`inline-flex items-center gap-1 text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${STATUS_STYLES[k.computed_status]}`}>
          {k.computed_status}
        </span>
      </td>
      <td className="px-3 py-2 font-mono text-[12px]">{k.current_uses}/{k.max_uses}</td>
      <td className="px-3 py-2 text-neutral-500 font-mono text-[11px]">{k.created_at?.slice(0, 10)}</td>
      <td className="px-3 py-2 text-neutral-500 font-mono text-[11px]">
        {k.expires_at ? k.expires_at.slice(0, 10) : "—"}
      </td>
      <td className="px-3 py-2 text-neutral-400 text-[12px] max-w-[180px] truncate">{k.label ?? "—"}</td>
      <td className="px-3 py-2 text-right">
        <div className="inline-flex items-center gap-1 relative">
          <button
            onClick={() => { navigator.clipboard.writeText(revealed ?? k.code); toast.success(revealed ? "Copied" : "Masked code copied — reveal to copy full key"); }}
            className="text-[11px] px-2 py-1 rounded border border-neutral-800 hover:border-neutral-600 inline-flex items-center gap-1"
          >
            <Copy className="h-3 w-3" /> Copy
          </button>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="text-[11px] p-1 rounded border border-neutral-800 hover:border-neutral-600"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-full mt-1 z-20 w-48 rounded-md border border-neutral-800 bg-neutral-900 shadow-lg py-1 text-left">
                <MenuItem icon={Eye} label="Show full key" onClick={() => { setMenuOpen(false); onReveal(); }} />
                <MenuItem icon={CalendarPlus} label="Extend expiration" onClick={() => { setMenuOpen(false); onExtend(); }} />
                <MenuItem icon={StickyNote} label="Edit notes" onClick={() => { setMenuOpen(false); onNotes(); }} />
                <MenuItem icon={Mail} label="Send by email" onClick={() => { setMenuOpen(false); onEmail(); }} />
                <div className="border-t border-neutral-800 my-1" />
                {k.is_revoked ? (
                  <MenuItem icon={RotateCcw} label="Unrevoke (7-day window)" onClick={() => { setMenuOpen(false); onUnrevoke(); }} />
                ) : (
                  <MenuItem icon={Ban} label="Revoke" danger onClick={() => { setMenuOpen(false); onRevoke(); }} />
                )}
              </div>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

function MenuItem({ icon: Icon, label, onClick, danger }: { icon: any; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick}
      className={`w-full text-left px-3 py-1.5 text-[12px] flex items-center gap-2 hover:bg-neutral-800 ${danger ? "text-red-300" : "text-neutral-200"}`}>
      <Icon className="h-3 w-3" /> {label}
    </button>
  );
}

// ============ Generate modal ============

function GenerateModal({ onClose, onGenerated, callAction }: {
  onClose: () => void;
  onGenerated: (keys: ProKey[]) => void;
  callAction: <T = any>(action: string, payload?: any, password?: string) => Promise<T>;
}) {
  const [quantity, setQuantity] = useState(1);
  const [planType, setPlanType] = useState<PlanType>("pro_monthly");
  const [lifetime, setLifetime] = useState(false);
  const [expiresAt, setExpiresAt] = useState<string>("");
  const [maxUses, setMaxUses] = useState(1);
  const [label, setLabel] = useState("");
  const [notes, setNotes] = useState("");
  const [pwd, setPwd] = useState("");
  const [busy, setBusy] = useState(false);

  // Plan duration days inferred from plan_type
  const planDurationDays = useMemo<number | null>(() => {
    switch (planType) {
      case "pro_monthly":
      case "team_monthly": return 30;
      case "pro_annual":
      case "team_annual": return 365;
      case "pro_lifetime": return null;
      default: return null;
    }
  }, [planType]);

  const submit = async () => {
    if (!pwd) { toast.error("Password required"); return; }
    setBusy(true);
    try {
      const res = await callAction<{ keys: ProKey[] }>("pro_key_generate", {
        quantity, plan_type: planType, plan_duration_days: planDurationDays,
        expires_at: lifetime ? null : (expiresAt || null),
        max_uses: maxUses, label: label || null, notes: notes || null,
      }, pwd);
      toast.success(`${res.keys?.length ?? 0} keys generated`);
      onGenerated(res.keys ?? []);
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <Backdrop onClose={onClose}>
      <div className="w-full max-w-md rounded-md border border-neutral-800 bg-neutral-900 p-5">
        <h2 className="text-sm font-semibold mb-4">Generate Pro keys</h2>
        <div className="space-y-3">
          <Field label="Quantity">
            <input type="number" min={1} max={1000} value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Math.min(1000, Number(e.target.value))))}
              className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm" />
          </Field>
          <Field label="Plan type">
            <select value={planType} onChange={(e) => setPlanType(e.target.value as PlanType)}
              className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm">
              {Object.entries(PLAN_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Key expiration">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-[12px]">
                <input type="checkbox" checked={lifetime} onChange={(e) => setLifetime(e.target.checked)} />
                Lifetime
              </label>
              {!lifetime && (
                <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)}
                  className="flex-1 h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm" />
              )}
            </div>
          </Field>
          <Field label="Max uses per key">
            <input type="number" min={1} max={10000} value={maxUses}
              onChange={(e) => setMaxUses(Math.max(1, Math.min(10000, Number(e.target.value))))}
              className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm" />
          </Field>
          <Field label="Label (optional)">
            <input value={label} onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Early Bird Batch 1"
              className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm" />
          </Field>
          <Field label="Internal notes (optional)">
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2}
              className="w-full rounded bg-neutral-950 border border-neutral-800 px-2 py-1 text-sm" />
          </Field>
          <Field label="Your password (confirm)">
            <input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} autoFocus
              className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm" />
          </Field>
        </div>
        <div className="flex justify-end gap-2 mt-5">
          <button onClick={onClose} className="text-[12px] px-3 py-1.5 text-neutral-400">Cancel</button>
          <button onClick={submit} disabled={busy || !pwd}
            className="text-[12px] px-3 py-1.5 rounded bg-neutral-100 text-neutral-900 disabled:opacity-60 inline-flex items-center gap-1.5">
            {busy && <Loader2 className="h-3 w-3 animate-spin" />} Generate
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

// ============ Generated result modal ============

function GeneratedResultModal({ keys, onClose }: { keys: ProKey[]; onClose: () => void }) {
  const csv = useMemo(() => toCSV(keys), [keys]);
  const copyAll = () => { navigator.clipboard.writeText(csv); toast.success("Copied all to clipboard"); };
  const exportCsv = () => {
    const blob = new Blob([csv], { type: "text/csv" });
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u; a.download = `sotas-pro-keys-${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(u);
  };

  return (
    <Backdrop onClose={onClose}>
      <div className="w-full max-w-2xl rounded-md border border-neutral-800 bg-neutral-900 p-5">
        <h2 className="text-sm font-semibold mb-1">{keys.length} keys generated</h2>
        <p className="text-xs text-amber-300 mb-4">Save them now. They won't be shown again in plain format.</p>
        <div className="max-h-[300px] overflow-auto rounded border border-neutral-800 bg-neutral-950 mb-4">
          <table className="w-full text-[11px] font-mono">
            <tbody>
              {keys.map((k) => (
                <tr key={k.id} className="border-b border-neutral-900">
                  <td className="px-3 py-1.5 text-emerald-300">{k.code}</td>
                  <td className="px-3 py-1.5 text-neutral-500">{k.label ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={copyAll} className="text-[12px] px-3 py-1.5 rounded border border-neutral-800 hover:border-neutral-600 inline-flex items-center gap-1.5">
            <Copy className="h-3 w-3" /> Copy all
          </button>
          <button onClick={exportCsv} className="text-[12px] px-3 py-1.5 rounded border border-neutral-800 hover:border-neutral-600 inline-flex items-center gap-1.5">
            <Download className="h-3 w-3" /> Export CSV
          </button>
          <button onClick={onClose} className="text-[12px] px-3 py-1.5 rounded bg-neutral-100 text-neutral-900">Done</button>
        </div>
      </div>
    </Backdrop>
  );
}

// ============ Action modals ============

function RevealModal({ k, onClose, onRevealed, callAction }: any) {
  const [pwd, setPwd] = useState(""); const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const res = await callAction("pro_key_reveal", { key_id: k.id }, pwd);
      onRevealed(res.code);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Backdrop onClose={onClose}>
      <div className="w-full max-w-sm rounded-md border border-neutral-800 bg-neutral-900 p-5">
        <h2 className="text-sm font-semibold mb-1">Show full key</h2>
        <p className="text-xs text-neutral-400 mb-4">This action is logged. Re-enter your password.</p>
        <input type="password" autoFocus value={pwd} onChange={(e) => setPwd(e.target.value)}
          className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm" />
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="text-[12px] px-3 py-1.5 text-neutral-400">Cancel</button>
          <button onClick={run} disabled={!pwd || busy}
            className="text-[12px] px-3 py-1.5 rounded bg-neutral-100 text-neutral-900 disabled:opacity-60">
            {busy ? "..." : "Reveal"}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

function RevokeModal({ k, onClose, onRevoked, callAction }: any) {
  const [pwd, setPwd] = useState(""); const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const res = await callAction("pro_key_revoke", { key_id: k.id }, pwd);
      toast.success(`Revoked${res.reverted_count ? ` — ${res.reverted_count} user(s) downgraded` : ""}`);
      onRevoked();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Backdrop onClose={onClose}>
      <div className="w-full max-w-sm rounded-md border border-neutral-800 bg-neutral-900 p-5">
        <h2 className="text-sm font-semibold mb-1">Revoke key</h2>
        <p className="text-xs text-neutral-400 mb-1 font-mono">{maskCode(k.code)}</p>
        <p className="text-xs text-red-300 mb-4">Any user using this key will be downgraded to Free. Reversible for 7 days.</p>
        <input type="password" autoFocus placeholder="Your password" value={pwd} onChange={(e) => setPwd(e.target.value)}
          className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm" />
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="text-[12px] px-3 py-1.5 text-neutral-400">Cancel</button>
          <button onClick={run} disabled={!pwd || busy}
            className="text-[12px] px-3 py-1.5 rounded bg-red-500/90 text-white disabled:opacity-60">
            {busy ? "..." : "Revoke"}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

function ExtendModal({ k, onClose, onDone, callAction }: any) {
  const [date, setDate] = useState(k.expires_at?.slice(0, 10) ?? "");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await callAction("pro_key_extend", { key_id: k.id, expires_at: date || null });
      toast.success("Expiration updated"); onDone();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Backdrop onClose={onClose}>
      <div className="w-full max-w-sm rounded-md border border-neutral-800 bg-neutral-900 p-5">
        <h2 className="text-sm font-semibold mb-3">Extend expiration</h2>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
          className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm" />
        <p className="text-[11px] text-neutral-500 mt-1">Leave empty to make the key lifetime.</p>
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="text-[12px] px-3 py-1.5 text-neutral-400">Cancel</button>
          <button onClick={run} disabled={busy} className="text-[12px] px-3 py-1.5 rounded bg-neutral-100 text-neutral-900">Save</button>
        </div>
      </div>
    </Backdrop>
  );
}

function NotesModal({ k, onClose, onDone, callAction }: any) {
  const [notes, setNotes] = useState(k.notes ?? "");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { await callAction("pro_key_update_notes", { key_id: k.id, notes }); toast.success("Notes saved"); onDone(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Backdrop onClose={onClose}>
      <div className="w-full max-w-md rounded-md border border-neutral-800 bg-neutral-900 p-5">
        <h2 className="text-sm font-semibold mb-3">Internal notes</h2>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={5}
          className="w-full rounded bg-neutral-950 border border-neutral-800 px-2 py-1 text-sm" />
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="text-[12px] px-3 py-1.5 text-neutral-400">Cancel</button>
          <button onClick={run} disabled={busy} className="text-[12px] px-3 py-1.5 rounded bg-neutral-100 text-neutral-900">Save</button>
        </div>
      </div>
    </Backdrop>
  );
}

function EmailModal({ k, onClose, onDone, callAction }: any) {
  const [to, setTo] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const res = await callAction("pro_key_send_email", { key_id: k.id, to, message });
      if (res?.sent === false) toast.info(res?.note ?? "Email infrastructure not configured yet — action was logged.");
      else toast.success("Email sent");
      onDone();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Backdrop onClose={onClose}>
      <div className="w-full max-w-sm rounded-md border border-neutral-800 bg-neutral-900 p-5">
        <h2 className="text-sm font-semibold mb-3">Send key by email</h2>
        <Field label="Recipient">
          <input type="email" autoFocus value={to} onChange={(e) => setTo(e.target.value)}
            placeholder="colleague@example.com"
            className="w-full h-8 rounded bg-neutral-950 border border-neutral-800 px-2 text-sm" />
        </Field>
        <div className="mt-3" />
        <Field label="Personal message (optional)">
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3}
            placeholder="Hey! Here's your Sotas Pro key…"
            className="w-full rounded bg-neutral-950 border border-neutral-800 px-2 py-1 text-sm" />
        </Field>
        <p className="text-[11px] text-neutral-500 mt-2">
          The email includes the key and a one-click <span className="font-mono">/redeem</span> link prefilled with it.
        </p>
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="text-[12px] px-3 py-1.5 text-neutral-400">Cancel</button>
          <button onClick={run} disabled={!to || busy} className="text-[12px] px-3 py-1.5 rounded bg-neutral-100 text-neutral-900 disabled:opacity-60">Send</button>
        </div>
      </div>
    </Backdrop>
  );
}

function Backdrop({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-[11px] uppercase tracking-wider text-neutral-500 mb-1">{label}</div>
      {children}
    </label>
  );
}
