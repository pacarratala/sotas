import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import { KeyRound, Sparkles, ArrowLeft, Shield, Check } from "lucide-react";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";

const KEY_REGEX = /^SOTAS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

const PLAN_LABELS: Record<string, string> = {
  pro_monthly: "Pro · Monthly",
  pro_annual: "Pro · Annual",
  pro_lifetime: "Pro · Lifetime",
  team_monthly: "Team · Monthly",
  team_annual: "Team · Annual",
};

const ERROR_MESSAGES: Record<string, string> = {
  invalid_format: "Invalid key format. Use SOTAS-XXXX-XXXX-XXXX.",
  not_found: "Invalid key.",
  expired: "This key has expired.",
  exhausted: "This key has already been used.",
  revoked: "This key has been revoked.",
  already_owned: "You've already redeemed this key.",
  downgrade_blocked: "Your current plan is equal to or higher than this key.",
  unauthenticated: "Please sign in to activate a key.",
};

function formatInput(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  let body = clean;
  if (body.startsWith("SOTAS")) body = body.slice(5);
  const groups: string[] = [];
  for (let i = 0; i < body.length && groups.length < 3; i += 4) {
    groups.push(body.slice(i, i + 4));
  }
  return ["SOTAS", ...groups].filter(Boolean).join("-");
}

export default function Redeem() {
  const navigate = useNavigate();
  const [code, setCode] = useState(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get("code");
      if (fromUrl) return formatInput(fromUrl);
    }
    return "SOTAS-";
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ plan: string; label: string | null } | null>(null);

  // Plan + admin context
  const [ctxLoading, setCtxLoading] = useState(true);
  const [isPro, setIsPro] = useState(false);
  const [planType, setPlanType] = useState<string | null>(null);
  const [planExpiresAt, setPlanExpiresAt] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [forceForm, setForceForm] = useState(false);
  // If user arrived with ?code= in URL, show the form even if Pro
  const hasUrlCode = typeof window !== "undefined" && !!new URLSearchParams(window.location.search).get("code");

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        navigate("/auth", { replace: true });
        return;
      }
      const uid = sessionData.session.user.id;
      const [profileRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("plan, plan_expires_at").eq("id", uid).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", uid),
      ]);
      if (!alive) return;
      const plan = (profileRes.data as any)?.plan ?? "free";
      setIsPro(plan === "pro");
      setPlanType(plan);
      setPlanExpiresAt((profileRes.data as any)?.plan_expires_at ?? null);
      const roles = (rolesRes.data ?? []).map((r: any) => r.role);
      setIsAdmin(roles.includes("admin") || roles.includes("super_admin"));
      setCtxLoading(false);
    })();
    return () => { alive = false; };
  }, [navigate]);

  const onChange = (v: string) => { setError(null); setCode(formatInput(v)); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!KEY_REGEX.test(code)) { setError(ERROR_MESSAGES.invalid_format); return; }
    setBusy(true); setError(null);
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("redeem-pro-key", { body: { code } });
      if (fnErr) throw new Error(fnErr.message);
      if (data?.error) { setError(ERROR_MESSAGES[data.error] ?? data.error); return; }
      setSuccess({ plan: data.plan, label: data.label });
      toast.success("Welcome to Pro!");
    } catch (err: any) {
      setError(err.message ?? "Something went wrong");
    } finally { setBusy(false); }
  };

  // -------- Success state --------
  if (success) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", duration: 0.5 }} className="max-w-md w-full text-center"
        >
          <motion.div
            initial={{ rotate: -180, scale: 0 }} animate={{ rotate: 0, scale: 1 }}
            transition={{ delay: 0.1, type: "spring" }}
            className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-6"
          >
            <Sparkles className="h-8 w-8 text-primary" />
          </motion.div>
          <h1 className="text-2xl font-semibold mb-2">Welcome to Pro!</h1>
          <p className="text-muted-foreground mb-1">
            Your account has been upgraded to{" "}
            <span className="font-medium text-foreground">{PLAN_LABELS[success.plan] ?? success.plan}</span>.
          </p>
          {success.label && <p className="text-xs text-muted-foreground mb-6">Key: {success.label}</p>}
          <button
            onClick={() => navigate("/inbox")}
            className="mt-6 inline-flex items-center justify-center rounded-md btn-sotas px-6 py-2.5 text-sm font-medium"
          >
            Start using Sotas Pro
          </button>
        </motion.div>
      </div>
    );
  }

  // -------- Loading --------
  if (ctxLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-xs text-muted-foreground">Loading…</div>
      </div>
    );
  }

  // -------- Header (shared) --------
  const Header = (
    <>
      <button onClick={() => navigate(-1)} className="text-xs text-muted-foreground hover:text-foreground mb-6 inline-flex items-center gap-1">
        <ArrowLeft className="h-3 w-3" /> Back
      </button>
      <div className="text-center mb-6">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 mb-3">
          <KeyRound className="h-6 w-6 text-primary" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight">Activate a Pro key</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Got a key from your admin or a teammate? Paste it below to unlock Pro.
        </p>
      </div>
    </>
  );

  // -------- Already-Pro state --------
  if (isPro && !forceForm && !hasUrlCode) {
    const expiresAt = planExpiresAt ? parseISO(planExpiresAt) : null;
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          {Header}
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-5 text-center">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-sotas shadow-brand mb-3">
              <Sparkles className="h-6 w-6 text-primary-foreground" />
            </div>
            <h2 className="text-base font-semibold text-foreground">You're already on Sotas Pro</h2>
            <p className="text-xs text-muted-foreground mt-1.5 inline-flex items-center justify-center gap-1.5">
              <Check className="h-3 w-3 text-emerald-500" />
              {expiresAt ? (
                <>Active until <span className="font-mono text-foreground/80">{format(expiresAt, "MMM d, yyyy")}</span></>
              ) : (
                <>Lifetime access — no expiration</>
              )}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                onClick={() => navigate("/inbox")}
                className="w-full h-10 rounded-md btn-sotas text-sm font-medium"
              >
                Back to app
              </button>
              {isAdmin && (
                <button
                  onClick={() => navigate("/admin/pro-keys")}
                  className="w-full h-10 rounded-md border border-border bg-card text-sm font-medium hover:bg-secondary inline-flex items-center justify-center gap-2"
                >
                  <Shield className="h-3.5 w-3.5" /> Manage Pro keys
                </button>
              )}
              <button
                onClick={() => setForceForm(true)}
                className="mt-1 text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
              >
                Have another key to activate?
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------- Form state (free user, or pro user with another key) --------
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {Header}

        {isPro && (
          <div className="mb-4 rounded-md border border-border bg-card px-3 py-2 text-[11px] text-muted-foreground text-center">
            You're already on Pro — activating another key may extend or replace your current plan.
          </div>
        )}

        <form onSubmit={submit} className="space-y-3">
          <input
            value={code}
            onChange={(e) => onChange(e.target.value)}
            placeholder="SOTAS-XXXX-XXXX-XXXX"
            autoFocus
            spellCheck={false}
            autoCapitalize="characters"
            className="w-full h-12 rounded-md border border-border bg-card px-4 text-center text-base font-mono tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          {error && <p className="text-xs text-destructive text-center">{error}</p>}
          <button
            type="submit"
            disabled={busy || !KEY_REGEX.test(code)}
            className="w-full h-11 rounded-md btn-sotas text-sm font-medium disabled:opacity-50"
          >
            {busy ? "Activating…" : "Activate Pro"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Don't have a key? Ask your workspace admin, or{" "}
          <a href="/roadmap" className="underline hover:text-foreground">check our roadmap</a>.
        </p>
      </div>
    </div>
  );
}
