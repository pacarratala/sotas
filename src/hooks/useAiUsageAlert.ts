import { useEffect } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

/**
 * Polls AI usage (task-ai + transcribe-voice) and warns the user
 * when they approach or hit their hourly limit.
 *
 * Thresholds:
 *  - 80% → warning toast (once per scope per hour)
 *  - 100% → blocking toast (once per scope per hour)
 *
 * Dedupe key is stored in sessionStorage so the same warning doesn't
 * spam the user across renders.
 */

const SCOPE_LABEL: Record<string, string> = {
  "task-ai": "Planification IA",
  "transcribe-voice": "Transcription vocale",
};

const POLL_MS = 60_000;
const WARN_RATIO = 0.8;

type UsageRow = {
  scope: string;
  used: number;
  max_allowed: number;
  window_seconds: number;
};

function hourBucket(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}-${d.getUTCHours()}`;
}

function alreadyNotified(scope: string, level: "warn" | "block"): boolean {
  try {
    const key = `sotas:ai-usage-alert:${scope}:${level}:${hourBucket()}`;
    if (sessionStorage.getItem(key)) return true;
    sessionStorage.setItem(key, "1");
    return false;
  } catch {
    return false;
  }
}

export function useAiUsageAlert() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    const check = async () => {
      const { data, error } = await supabase.rpc("get_my_ai_usage");
      if (cancelled || error || !data) return;
      for (const row of data as UsageRow[]) {
        if (!row.max_allowed) continue;
        const ratio = row.used / row.max_allowed;
        const label = SCOPE_LABEL[row.scope] ?? row.scope;
        if (ratio >= 1 && !alreadyNotified(row.scope, "block")) {
          toast.error(`Limite IA atteinte — ${label}`, {
            description: `Tu as utilisé ${row.used}/${row.max_allowed} appels sur la dernière heure. Passe au plan Pro pour augmenter ta limite.`,
            duration: 10_000,
          });
        } else if (ratio >= WARN_RATIO && !alreadyNotified(row.scope, "warn")) {
          toast.warning(`Bientôt à la limite IA — ${label}`, {
            description: `${row.used}/${row.max_allowed} appels utilisés sur la dernière heure. Pense à passer au plan supérieur si tu en as besoin.`,
            duration: 8_000,
          });
        }
      }
    };

    check();
    const id = window.setInterval(check, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [user?.id]);
}
