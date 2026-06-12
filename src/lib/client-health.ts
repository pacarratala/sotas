import type { Task } from "@/hooks/useTasks";
import type { NoteLike, TimeEntryLike } from "@/lib/client-metrics";
import { formatRelative } from "@/lib/client-metrics";

export { formatRelative };

export type ClientHealthStatus = "healthy" | "at-risk" | "critical";

export interface ClientHealthInput {
  tasks: Task[];
  notes: NoteLike[];
  timeEntries: TimeEntryLike[];
  subProjectIds: string[];
  now?: Date;
}

export interface ClientHealth {
  status: ClientHealthStatus;
  lastActivityAt: Date | null;
  overdueCount: number;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function parseDateOnly(s: string | null): Date | null {
  if (!s) return null;
  const [y, m, d] = s.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

/**
 * Pure: derives client health from tasks, notes and time entries scoped to
 * the client's sub-projects. First matching rule wins:
 *  - critical: ≥3 overdue OR no activity in last 14 days
 *  - at-risk:  1–2 overdue OR no activity in last 7 days
 *  - healthy:  otherwise
 */
export function getClientHealth(input: ClientHealthInput): ClientHealth {
  const { tasks, notes, timeEntries, subProjectIds, now = new Date() } = input;
  const projectSet = new Set(subProjectIds);
  const today = startOfDay(now);

  let overdueCount = 0;
  let lastActivity: number | null = null;
  const bump = (ts: number) => {
    if (lastActivity === null || ts > lastActivity) lastActivity = ts;
  };

  for (const t of tasks) {
    if (!t.project_id || !projectSet.has(t.project_id) || t.archived) continue;
    if (!t.completed) {
      const due = parseDateOnly(t.scheduled_date);
      if (due && due < today) overdueCount++;
    }
    if (t.completed && t.completed_at) {
      bump(new Date(t.completed_at).getTime());
    }
  }

  for (const n of notes) {
    if (n.archived) continue;
    if (!n.project_id || !projectSet.has(n.project_id)) continue;
    bump(new Date(n.created_at).getTime());
  }

  for (const e of timeEntries) {
    const inScope =
      (e.project_id && projectSet.has(e.project_id)) ||
      (e.task_id &&
        tasks.some(
          (t) => t.id === e.task_id && t.project_id && projectSet.has(t.project_id),
        ));
    if (!inScope) continue;
    bump(new Date(e.started_at).getTime());
  }

  const lastActivityAt = lastActivity !== null ? new Date(lastActivity) : null;
  const daysSinceActivity =
    lastActivityAt === null
      ? Infinity
      : Math.floor((now.getTime() - lastActivityAt.getTime()) / 86_400_000);

  let status: ClientHealthStatus;
  if (overdueCount >= 3 || daysSinceActivity >= 14) {
    status = "critical";
  } else if (overdueCount >= 1 || daysSinceActivity >= 7) {
    status = "at-risk";
  } else {
    status = "healthy";
  }

  return { status, lastActivityAt, overdueCount };
}
