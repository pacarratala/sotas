import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export type PlanTier = "free" | "pro";

/** Reads profiles.plan. Defaults to "free" while loading or if missing. */
export function usePlan() {
  const { user } = useAuth();
  const [plan, setPlan] = useState<PlanTier>("free");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    let alive = true;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("plan")
        .eq("id", user.id)
        .maybeSingle();
      if (!alive) return;
      const value = ((data as any)?.plan as string | undefined) ?? "free";
      setPlan(value === "pro" ? "pro" : "free");
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [user]);

  return { plan, isPro: plan === "pro", isFree: plan === "free", loading };
}
