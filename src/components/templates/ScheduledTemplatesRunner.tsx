import { useEffect } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import {
  processDueSchedules,
  getDueSchedules,
  runDueSchedule,
  getConfirmScheduledRuns,
  wasAutorunRecent,
  markAutorun,
} from "@/lib/template-schedules";

/**
 * Lazy runner for scheduled template applications.
 * - On mount and every 5 minutes, checks for due schedules.
 * - Auto-runs them silently unless the user has enabled
 *   "Confirm before running scheduled templates" — then shows a toast with a "Run now" action.
 */
export function ScheduledTemplatesRunner() {
  const { user } = useAuth();
  const qc = useQueryClient();

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const tick = async () => {
      if (cancelled) return;
      if (wasAutorunRecent(5)) return;
      try {
        const confirmBeforeRun = getConfirmScheduledRuns();
        if (confirmBeforeRun) {
          const due = await getDueSchedules(user.id);
          if (due.length === 0) return;
          markAutorun();
          toast.info(
            `${due.length} scheduled template${due.length === 1 ? "" : "s"} ready to run`,
            {
              action: {
                label: "Run now",
                onClick: async () => {
                  let ok = 0;
                  for (const s of due) {
                    try { await runDueSchedule(s.id); ok++; } catch (e) { console.error(e); }
                  }
                  toast.success(`Applied ${ok} scheduled template${ok === 1 ? "" : "s"}`);
                  qc.invalidateQueries({ queryKey: ["tasks"] });
                  qc.invalidateQueries({ queryKey: ["projects"] });
                  qc.invalidateQueries({ queryKey: ["template-schedules"] });
                },
              },
              duration: 12_000,
            },
          );
        } else {
          const count = await processDueSchedules(user.id);
          markAutorun();
          if (count > 0) {
            toast.success(
              `Applied ${count} scheduled template${count === 1 ? "" : "s"} today`,
            );
            qc.invalidateQueries({ queryKey: ["tasks"] });
            qc.invalidateQueries({ queryKey: ["projects"] });
            qc.invalidateQueries({ queryKey: ["template-schedules"] });
          }
        }
      } catch (e) {
        console.error("ScheduledTemplatesRunner error", e);
      }
    };

    // Initial run after a short delay so the app finishes hydrating
    const t = setTimeout(tick, 1500);
    const interval = setInterval(tick, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearTimeout(t);
      clearInterval(interval);
    };
  }, [user, qc]);

  return null;
}
