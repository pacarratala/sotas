import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export interface OnboardingProfile {
  display_name: string | null;
  onboarded_at: string | null;
  tour_completed_at: string | null;
  first_plan_at: string | null;
  checklist_dismissed_at: string | null;
  onboarding_tour_completed: boolean;
  onboarding_tour_current_step: number;
  default_workspace: string | null;
}

const SELECT = "display_name, onboarded_at, tour_completed_at, first_plan_at, checklist_dismissed_at, onboarding_tour_completed, onboarding_tour_current_step, default_workspace";

export function useOnboardingProfile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user?.id) {
      setProfile(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from("profiles")
      .select(SELECT)
      .eq("id", user.id)
      .maybeSingle();
    setProfile((data as unknown as OnboardingProfile) ?? null);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => { refresh(); }, [refresh]);

  const update = useCallback(
    async (patch: Partial<OnboardingProfile>) => {
      if (!user?.id) return;
      setProfile((prev) => (prev ? { ...prev, ...patch } : ({ ...patch } as OnboardingProfile)));
      await supabase.from("profiles").update(patch as never).eq("id", user.id);
    },
    [user?.id]
  );

  return { profile, loading, refresh, update };
}
