import { useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { Task } from "@/hooks/useTasks";
import type { PlannerPreferences } from "@/hooks/usePlannerPreferences";
import type { ExternalEvent } from "@/hooks/useExternalCalendar";
import { format } from "date-fns";

export interface ScheduledBlock {
  taskId: string;
  startTime: string; // HH:MM
  durationMinutes: number;
  reason: string;
}

export interface UnscheduledItem {
  taskId: string;
  recommendation: string;
}

export interface PlanResult {
  summary?: string;
  scheduled: ScheduledBlock[];
  unscheduled: UnscheduledItem[];
}

interface BusySlot {
  start: string;
  end: string;
  title?: string;
}

function eventsToBusy(events: ExternalEvent[], dayKey: string): BusySlot[] {
  return events
    .filter((e) => !e.allDay && e.start.startsWith(dayKey))
    .map((e) => ({
      start: format(new Date(e.start), "HH:mm"),
      end: format(new Date(e.end), "HH:mm"),
      title: e.title,
    }));
}

function lockedTasksToBusy(tasks: Task[], prefs: PlannerPreferences): BusySlot[] {
  return tasks
    .filter((t) => t.scheduled_time)
    .map((t) => {
      const [h, m] = t.scheduled_time!.split(":").map(Number);
      const dur = t.duration_minutes ?? prefs.default_focus_minutes;
      const startM = h * 60 + m;
      const endM = startM + dur;
      const pad = (n: number) => String(n).padStart(2, "0");
      return {
        start: `${pad(Math.floor(startM / 60))}:${pad(startM % 60)}`,
        end: `${pad(Math.floor(endM / 60))}:${pad(endM % 60)}`,
        title: t.title,
      };
    });
}

export function usePlanMyDay() {
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState<PlanResult | null>(null);

  const generatePlan = useCallback(
    async (params: {
      candidateTasks: Task[];
      lockedTasks: Task[];
      externalEvents: ExternalEvent[];
      preferences: PlannerPreferences;
      date: Date;
    }) => {
      const { candidateTasks, lockedTasks, externalEvents, preferences, date } = params;
      setLoading(true);
      setPlan(null);

      const dayKey = format(date, "yyyy-MM-dd");
      const busySlots = [
        ...eventsToBusy(externalEvents, dayKey),
        ...lockedTasksToBusy(lockedTasks, preferences),
      ];

      try {
        const { data, error } = await supabase.functions.invoke("task-ai", {
          body: {
            action: "plan_my_day",
            currentDate: dayKey,
            preferences,
            busySlots,
            candidateTasks: candidateTasks.map((t) => ({
              id: t.id,
              title: t.title,
              priority: t.priority,
              duration_minutes: t.duration_minutes,
              scheduled_date: t.scheduled_date,
              status: t.status,
            })),
          },
        });
        if (error) throw error;
        if (data?.result?.scheduled) {
          setPlan(data.result as PlanResult);
        } else if (data?.error) {
          toast.error(data.error);
        }
      } catch (e: any) {
        console.error("Plan my day error:", e);
        toast.error("Could not build today's plan. Please try again.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const applyPlan = useCallback(
    async (
      planToApply: PlanResult,
      candidateTasks: Task[],
      date: Date,
      updateTask: (id: string, patch: Partial<Task>) => Promise<unknown> | void
    ) => {
      const dayKey = format(date, "yyyy-MM-dd");
      // Snapshot for undo
      const snapshots = new Map<string, Partial<Task>>();
      candidateTasks.forEach((t) => {
        snapshots.set(t.id, {
          scheduled_date: t.scheduled_date,
          scheduled_time: t.scheduled_time,
          duration_minutes: t.duration_minutes,
          bucket: t.bucket,
        });
      });

      const ops: Promise<unknown>[] = [];
      for (const block of planToApply.scheduled) {
        const time = block.startTime.length === 5 ? `${block.startTime}:00` : block.startTime;
        ops.push(
          Promise.resolve(
            updateTask(block.taskId, {
              bucket: "today" as Task["bucket"],
              scheduled_date: dayKey,
              scheduled_time: time,
              duration_minutes: block.durationMinutes,
            })
          )
        );
      }
      await Promise.all(ops);

      // Mark first_plan_at for the Getting Started checklist (best-effort)
      try {
        const { data: u } = await supabase.auth.getUser();
        if (u?.user?.id) {
          await supabase
            .from("profiles")
            .update({ first_plan_at: new Date().toISOString() })
            .eq("id", u.user.id)
            .is("first_plan_at", null);
        }
      } catch { /* ignore */ }

      toast.success("Your day is planned!", {
        description: `Scheduled ${planToApply.scheduled.length} task${planToApply.scheduled.length === 1 ? "" : "s"} for today`,
        action: {
          label: "Undo",
          onClick: () => {
            planToApply.scheduled.forEach((b) => {
              const snap = snapshots.get(b.taskId);
              if (snap) updateTask(b.taskId, snap);
            });
          },
        },
        duration: 6000,
      });
    },
    []
  );

  return { loading, plan, setPlan, generatePlan, applyPlan };
}
