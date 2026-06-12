/**
 * Pure selector that turns raw client data + a ReportConfig into the
 * fully-resolved data structure consumed by both the on-screen preview
 * and the PDF / CSV generators.
 */
import type { Task } from "@/hooks/useTasks";
import {
  formatHm,
  getClientRecentActivity,
  type NoteLike,
  type TimeEntryLike,
} from "@/lib/client-metrics";
import {
  formatPeriodLabel,
  resolveReportRange,
  type ReportConfig,
} from "@/lib/report-config";

export interface ReportRawData {
  clientName: string;
  tasks: Task[];
  notes: NoteLike[];
  timeEntries: TimeEntryLike[];
  subProjectIds: string[];
  projectNames: Map<string, string>;
}

export interface ReportTotals {
  hours: number;
  seconds: number;
  tasksCompleted: number;
  completionRate: number; // 0-100
}

export interface ReportProjectRow {
  projectId: string;
  projectName: string;
  seconds: number;
  hours: number;
  percent: number;
}

export interface ReportCompletedTask {
  id: string;
  referenceId: string | null;
  title: string;
  projectName: string;
  completedAt: Date;
  hoursTracked: number;
}

export interface ReportActivityEvent {
  id: string;
  at: Date;
  text: string;
}

export interface ReportTimeEntryRow {
  id: string;
  startedAt: Date;
  endedAt: Date | null;
  durationSeconds: number;
  projectName: string;
  taskTitle: string;
  note: string;
}

export interface ReportChecklistItem {
  title: string;
  is_done: boolean;
}

export interface ReportData {
  clientName: string;
  period: {
    start: Date;
    end: Date;
    label: string;
    issuedOn: Date;
  };
  totals: ReportTotals;
  timeByProject: ReportProjectRow[];
  completedTasks: ReportCompletedTask[];
  activity: ReportActivityEvent[];
  timeEntries: ReportTimeEntryRow[];
  checklistsByTaskId?: Map<string, ReportChecklistItem[]>;
}

/** Fetch checklist items for the given task ids, grouped by task_id. */
export async function fetchReportChecklists(
  taskIds: string[],
): Promise<Map<string, ReportChecklistItem[]>> {
  const map = new Map<string, ReportChecklistItem[]>();
  if (taskIds.length === 0) return map;
  const { supabase } = await import("@/integrations/supabase/client");
  const { data, error } = await (supabase as any)
    .from("task_checklist_items")
    .select("task_id, title, is_done, sort_order")
    .in("task_id", taskIds)
    .order("sort_order", { ascending: true });
  if (error) throw error;
  for (const row of (data ?? []) as any[]) {
    const arr = map.get(row.task_id) ?? [];
    arr.push({ title: row.title, is_done: !!row.is_done });
    map.set(row.task_id, arr);
  }
  return map;
}

export function buildReportData(
  raw: ReportRawData,
  config: ReportConfig,
  now: Date = new Date(),
): ReportData {
  const { start, end } = resolveReportRange(config, now);
  const projectSet = new Set(raw.subProjectIds);

  const taskToProject = new Map<string, string>();
  for (const t of raw.tasks) {
    if (t.project_id && projectSet.has(t.project_id)) {
      taskToProject.set(t.id, t.project_id);
    }
  }

  // Scoped time entries
  const entries: ReportTimeEntryRow[] = [];
  const projectSeconds = new Map<string, number>();
  const taskTrackedSeconds = new Map<string, number>();
  let totalSeconds = 0;

  for (const e of raw.timeEntries) {
    const startedAt = new Date(e.started_at);
    if (startedAt < start || startedAt >= end) continue;
    let pid: string | null = null;
    if (e.project_id && projectSet.has(e.project_id)) pid = e.project_id;
    else if (e.task_id && taskToProject.has(e.task_id))
      pid = taskToProject.get(e.task_id)!;
    if (!pid) continue;

    const secs = e.duration_seconds ?? 0;
    totalSeconds += secs;
    projectSeconds.set(pid, (projectSeconds.get(pid) ?? 0) + secs);
    if (e.task_id) {
      taskTrackedSeconds.set(
        e.task_id,
        (taskTrackedSeconds.get(e.task_id) ?? 0) + secs,
      );
    }

    const task = e.task_id ? raw.tasks.find((t) => t.id === e.task_id) : null;
    entries.push({
      id: `${e.task_id ?? pid}-${e.started_at}`,
      startedAt,
      endedAt: e.ended_at ? new Date(e.ended_at) : null,
      durationSeconds: secs,
      projectName: raw.projectNames.get(pid) ?? "—",
      taskTitle: task?.title ?? "",
      note: e.note ?? "",
    });
  }
  entries.sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());

  // Time by project (desc, non-zero only)
  const timeByProject: ReportProjectRow[] = [...projectSeconds.entries()]
    .filter(([, s]) => s > 0)
    .map(([pid, secs]) => ({
      projectId: pid,
      projectName: raw.projectNames.get(pid) ?? "—",
      seconds: secs,
      hours: Math.round((secs / 3600) * 10) / 10,
      percent: totalSeconds > 0 ? Math.round((secs / totalSeconds) * 100) : 0,
    }))
    .sort((a, b) => b.seconds - a.seconds);

  // Completed tasks in the period
  const completedTasks: ReportCompletedTask[] = raw.tasks
    .filter(
      (t) =>
        t.project_id &&
        projectSet.has(t.project_id) &&
        t.completed &&
        t.completed_at &&
        new Date(t.completed_at) >= start &&
        new Date(t.completed_at) < end,
    )
    .map((t) => ({
      id: t.id,
      referenceId: t.reference_id ?? null,
      title: t.title,
      projectName: raw.projectNames.get(t.project_id!) ?? "—",
      completedAt: new Date(t.completed_at!),
      hoursTracked:
        Math.round(((taskTrackedSeconds.get(t.id) ?? 0) / 3600) * 10) / 10,
    }))
    .sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime());

  // Completion rate: completed / (completed + still-active-overdue) in window
  const completedInWindow = completedTasks.length;
  const stillActiveOverdue = raw.tasks.filter((t) => {
    if (!t.project_id || !projectSet.has(t.project_id)) return false;
    if (t.completed) return false;
    if (!t.scheduled_date) return false;
    const due = new Date(t.scheduled_date);
    return due >= start && due < end && due < now;
  }).length;
  const denom = completedInWindow + stillActiveOverdue;
  const completionRate = denom === 0 ? 100 : Math.round((completedInWindow / denom) * 100);

  // Activity log (up to 50 events for the PDF, preview will slice)
  const activity = getClientRecentActivity(
    raw.tasks,
    raw.notes,
    raw.timeEntries,
    raw.subProjectIds,
    raw.projectNames,
    50,
    start,
    end,
  ).map((a) => ({ id: a.id, at: a.at, text: a.text }));

  return {
    clientName: raw.clientName,
    period: {
      start,
      end,
      label: formatPeriodLabel(config, now),
      issuedOn: now,
    },
    totals: {
      hours: Math.round((totalSeconds / 3600) * 10) / 10,
      seconds: totalSeconds,
      tasksCompleted: completedTasks.length,
      completionRate,
    },
    timeByProject,
    completedTasks,
    activity,
    timeEntries: entries,
  };
}

// Re-export so PDF generator can format durations consistently.
export { formatHm };
