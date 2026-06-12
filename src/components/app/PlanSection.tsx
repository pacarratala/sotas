import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles, KeyRound, Check, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { format, parseISO, differenceInDays } from "date-fns";

interface PlanInfo {
  plan: string | null;
  plan_expires_at: string | null;
  plan_source: string | null;
}

export function PlanSection() {
  const { user } = useAuth();
  const [info, setInfo] = useState<PlanInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("plan, plan_expires_at, plan_source")
        .eq("id", user.id)
        .maybeSingle();
      if (!alive) return;
      setInfo((data as PlanInfo) ?? { plan: "free", plan_expires_at: null, plan_source: null });
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [user]);

  const isPro = info?.plan === "pro";
  const expiresAt = info?.plan_expires_at ? parseISO(info.plan_expires_at) : null;
  const daysLeft = expiresAt ? differenceInDays(expiresAt, new Date()) : null;
  const expiringSoon = daysLeft !== null && daysLeft <= 14 && daysLeft >= 0;

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wider">Plan</h2>

      {loading ? (
        <div className="rounded-lg border border-border bg-card p-4 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading plan…
        </div>
      ) : isPro ? (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 flex items-start gap-3">
          <div className="shrink-0 h-9 w-9 rounded-full bg-sotas inline-flex items-center justify-center shadow-brand">
            <Sparkles className="h-4 w-4 text-primary-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">Sotas Pro</span>
              <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
                <Check className="h-3 w-3" /> Active
              </span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {expiresAt ? (
                <>
                  Renews / expires on{" "}
                  <span className="font-mono text-foreground/80">{format(expiresAt, "MMM d, yyyy")}</span>
                  {daysLeft !== null && daysLeft >= 0 && (
                    <span className={expiringSoon ? "ml-1 text-amber-600 dark:text-amber-300" : "ml-1"}>
                      ({daysLeft} day{daysLeft === 1 ? "" : "s"} left)
                    </span>
                  )}
                  .
                </>
              ) : (
                <>Lifetime access — no expiration.</>
              )}
              {info?.plan_source === "pro_key" && <span className="ml-1">Activated via Pro key.</span>}
            </div>
            {expiringSoon && (
              <Link
                to="/redeem"
                className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-primary hover:underline"
              >
                <KeyRound className="h-3 w-3" /> Activate another Pro key to extend
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-border bg-card p-4 flex items-start gap-3">
          <div className="shrink-0 h-9 w-9 rounded-full bg-muted inline-flex items-center justify-center">
            <Sparkles className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">Free plan</span>
              <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-border text-muted-foreground">
                Limited
              </span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              Upgrade to Pro to unlock AI planning, external calendars, teams, advanced exports, and unlimited tasks/projects.
            </div>
            <Link
              to="/redeem"
              className="mt-3 inline-flex items-center gap-1.5 h-8 px-3 rounded btn-sotas text-[12px] font-medium"
            >
              <KeyRound className="h-3.5 w-3.5" /> Activate a Pro key
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
