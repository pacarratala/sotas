import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";
import { useTasks } from "./useTasks";
import { useProjects } from "./useProjects";
import { useOnboardingProfile } from "./useOnboardingProfile";
import { useExternalCalendar } from "./useExternalCalendar";

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export function useGettingStarted() {
  const { user } = useAuth();
  const { tasks } = useTasks(user?.id ?? null);
  const { projects } = useProjects(user?.id ?? null);
  const { profile, update } = useOnboardingProfile();
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 24 * 3600 * 1000);
  const { googleConnected } = useExternalCalendar(today, tomorrow);

  const [counts, setCounts] = useState({ notes: 0, timers: 0, teamMembers: 0 });

  useEffect(() => {
    if (!user?.id) return;
    let cancel = false;
    (async () => {
      const [notesRes, timersRes, teamRes] = await Promise.all([
        supabase.from("notes").select("id", { count: "exact", head: true }).eq("user_id", user.id),
        supabase.from("time_entries").select("id", { count: "exact", head: true }).eq("user_id", user.id),
        supabase.from("team_members").select("id", { count: "exact", head: true }).eq("user_id", user.id),
      ]);
      if (cancel) return;
      setCounts({
        notes: notesRes.count ?? 0,
        timers: timersRes.count ?? 0,
        teamMembers: teamRes.count ?? 0,
      });
    })();
    return () => { cancel = true; };
  }, [user?.id, tasks.length, projects.length]);

  const items: ChecklistItem[] = [
    { id: "task", label: "Create your first task", done: tasks.length > 0 },
    { id: "project", label: "Create your first project", done: projects.length > 0 },
    { id: "complete", label: "Complete a task", done: tasks.some((t) => t.completed) },
    { id: "calendar", label: "Connect Google Calendar", done: !!googleConnected },
    { id: "plan", label: "Use Plan my day", done: !!profile?.first_plan_at },
    { id: "timer", label: "Start a timer", done: counts.timers > 0 },
    { id: "note", label: "Create your first note", done: counts.notes > 0 },
    { id: "invite", label: "Invite a teammate", done: counts.teamMembers > 1 },
  ];

  const completed = items.filter((i) => i.done).length;
  const total = items.length;
  const allDone = completed === total;
  const dismissed = !!profile?.checklist_dismissed_at;
  const visible = !dismissed && !allDone;

  const dismiss = () => update({ checklist_dismissed_at: new Date().toISOString() });

  return { items, completed, total, allDone, visible, dismiss };
}
