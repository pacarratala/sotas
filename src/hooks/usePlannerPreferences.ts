import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface PlannerPreferences {
  work_start: string; // "HH:MM" or "HH:MM:SS"
  work_end: string;
  lunch_start: string;
  lunch_duration_minutes: number;
  default_focus_minutes: number;
  energy_peak: "morning" | "afternoon" | "evening";
  daily_task_goal: number;
  weekly_task_goal: number;
}

export const DEFAULT_PLANNER_PREFS: PlannerPreferences = {
  work_start: "09:00",
  work_end: "18:00",
  lunch_start: "12:30",
  lunch_duration_minutes: 60,
  default_focus_minutes: 30,
  energy_peak: "morning",
  daily_task_goal: 5,
  weekly_task_goal: 25,
};

function trimSeconds(t: string) {
  return t.length > 5 ? t.slice(0, 5) : t;
}

export function usePlannerPreferences() {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<PlannerPreferences>(DEFAULT_PLANNER_PREFS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("planner_preferences")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      if (data) {
        setPrefs({
          work_start: trimSeconds(data.work_start),
          work_end: trimSeconds(data.work_end),
          lunch_start: trimSeconds(data.lunch_start),
          lunch_duration_minutes: data.lunch_duration_minutes,
          default_focus_minutes: data.default_focus_minutes,
          energy_peak: data.energy_peak as PlannerPreferences["energy_peak"],
          daily_task_goal: (data as any).daily_task_goal ?? DEFAULT_PLANNER_PREFS.daily_task_goal,
          weekly_task_goal: (data as any).weekly_task_goal ?? DEFAULT_PLANNER_PREFS.weekly_task_goal,
        });
      }
      setLoaded(true);
    })();
  }, [user]);

  const save = useCallback(
    async (patch: Partial<PlannerPreferences>) => {
      if (!user) return;
      const next = { ...prefs, ...patch };
      setPrefs(next);
      await supabase
        .from("planner_preferences")
        .upsert({ user_id: user.id, ...next }, { onConflict: "user_id" });
    },
    [user, prefs]
  );

  return { prefs, save, loaded };
}
