import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type StatsPeriod = "this_week" | "last_week" | "last_30d";

export interface TeamMemberStats {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  role: string;
  done_count: number;
  in_progress_count: number;
  overdue_count: number;
  upcoming_count: number;
  tracked_seconds: number;
  planned_minutes: number;
  daily_done: Record<string, number>;
}

export interface TeamActivityEntry {
  id: string;
  task_id: string;
  task_title: string;
  actor_id: string;
  actor_name: string;
  actor_avatar: string | null;
  field: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

export function getPeriodRange(period: StatsPeriod): { from: Date; to: Date } {
  const to = new Date();
  const from = new Date();
  if (period === "this_week") {
    const day = from.getDay() || 7; // Mon=1..Sun=7
    from.setHours(0, 0, 0, 0);
    from.setDate(from.getDate() - (day - 1));
  } else if (period === "last_week") {
    const day = from.getDay() || 7;
    from.setHours(0, 0, 0, 0);
    from.setDate(from.getDate() - (day - 1) - 7);
    to.setHours(0, 0, 0, 0);
    to.setDate(to.getDate() - (to.getDay() || 7) + 1);
  } else {
    from.setDate(from.getDate() - 30);
  }
  return { from, to };
}

export function useTeamStats(teamId: string | null, period: StatsPeriod) {
  return useQuery({
    queryKey: ["team_stats", teamId, period],
    enabled: !!teamId,
    staleTime: 60_000,
    queryFn: async (): Promise<TeamMemberStats[]> => {
      const { from, to } = getPeriodRange(period);
      const { data, error } = await (supabase.rpc as any)("get_team_stats", {
        _team_id: teamId,
        _from: from.toISOString(),
        _to: to.toISOString(),
      });
      if (error) throw error;
      return ((data ?? []) as any[]).map((r) => ({
        ...r,
        daily_done: (r.daily_done ?? {}) as Record<string, number>,
        done_count: Number(r.done_count ?? 0),
        in_progress_count: Number(r.in_progress_count ?? 0),
        overdue_count: Number(r.overdue_count ?? 0),
        upcoming_count: Number(r.upcoming_count ?? 0),
        tracked_seconds: Number(r.tracked_seconds ?? 0),
        planned_minutes: Number(r.planned_minutes ?? 0),
      })) as TeamMemberStats[];
    },
  });
}

export function useTeamActivity(teamId: string | null, limit = 30) {
  return useQuery({
    queryKey: ["team_activity", teamId, limit],
    enabled: !!teamId,
    staleTime: 30_000,
    queryFn: async (): Promise<TeamActivityEntry[]> => {
      const { data, error } = await (supabase.rpc as any)("get_team_activity", {
        _team_id: teamId,
        _limit: limit,
      });
      if (error) throw error;
      return (data ?? []) as TeamActivityEntry[];
    },
  });
}
