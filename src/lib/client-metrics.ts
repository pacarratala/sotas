import type { Task } from "@/hooks/useTasks";

export interface TimeEntryLike {
  id?: string;
  task_id: string | null;
  project_id: string | null;
  started_at: string;
  ended_at?: string | null;
  duration_seconds: number | null;
  note?: string | null;
}


export interface ClientMetricsInput {
  tasks: Task[];
  timeEntries: TimeEntryLike[];
  subProjectIds: string[];
  now?: Date;
}

export interface ClientMetrics {
  activeTasks: number;
  overdueTasks: number;
  hoursThisMonth: number;
  deliverables7d: number;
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
 * Compute key metrics for a Client Cockpit.
 * Pure function: same inputs → same outputs. Reused by report export.
 */
export function getClientMetrics(input: ClientMetricsInput): ClientMetrics {
  const { tasks, timeEntries, subProjectIds, now = new Date() } = input;
  const projectSet = new Set(subProjectIds);
  const today = startOfDay(now);
  const in7Days = new Date(today);
  in7Days.setDate(in7Days.getDate() + 7);

  const clientTasks = tasks.filter(
    (t) => t.project_id && projectSet.has(t.project_id) && !t.archived,
  );

  let activeTasks = 0;
  let overdueTasks = 0;
  let deliverables7d = 0;

  for (const t of clientTasks) {
    if (!t.completed) activeTasks++;
    const due = parseDateOnly(t.scheduled_date);
    if (!due || t.completed) continue;
    if (due < today) {
      overdueTasks++;
    } else if (due >= today && due <= in7Days) {
      deliverables7d++;
    }
  }

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const taskIds = new Set(clientTasks.map((t) => t.id));

  let totalSeconds = 0;
  for (const e of timeEntries) {
    const inScope =
      (e.task_id && taskIds.has(e.task_id)) ||
      (e.project_id && projectSet.has(e.project_id));
    if (!inScope) continue;
    const started = new Date(e.started_at);
    if (started < monthStart || started >= monthEnd) continue;
    totalSeconds += e.duration_seconds ?? 0;
  }

  const hoursThisMonth = Math.round((totalSeconds / 3600) * 10) / 10;

  return { activeTasks, overdueTasks, hoursThisMonth, deliverables7d };
}

export function formatHours(h: number): string {
  if (!h) return "0h";
  return `${h.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h`;
}

export function formatHm(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h <= 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatRelative(date: Date | string | null, now: Date = new Date()): string {
  if (!date) return "No activity yet";
  const d = typeof date === "string" ? new Date(date) : date;
  const diffMs = now.getTime() - d.getTime();
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 1) return "just now";
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d ago`;
  if (days < 30) return `${Math.max(1, Math.round(days / 7))} w ago`;
  const months = Math.max(1, Math.floor(days / 30));
  return `${months} mo ago`;
}

export function formatDueDayLabel(date: Date): string {
  const day = date.toLocaleDateString("en-US", { weekday: "short" });
  return `${day} ${date.getDate()}`;
}

export type TaskStatusLite =
  | "todo"
  | "in_progress"
  | "on_hold"
  | "review"
  | "done";

export interface ActiveTaskRow {
  id: string;
  title: string;
  status: TaskStatusLite;
  completed: boolean;
  daysOverdue: number; // 0 if not overdue
}

export interface ActiveTasksGroup {
  projectId: string;
  total: number; // active + completed (non-archived) in scope
  completed: number;
  active: ActiveTaskRow[];
}

/**
 * Active (non-completed, non-archived) tasks grouped by sub-project id.
 * Groups with zero active tasks are omitted.
 */
export function getClientActiveTasks(
  tasks: Task[],
  subProjectIds: string[],
  now: Date = new Date(),
): ActiveTasksGroup[] {
  const today = startOfDay(now);
  const groups = new Map<string, ActiveTasksGroup>();
  for (const pid of subProjectIds) {
    groups.set(pid, { projectId: pid, total: 0, completed: 0, active: [] });
  }
  for (const t of tasks) {
    if (!t.project_id || t.archived) continue;
    const g = groups.get(t.project_id);
    if (!g) continue;
    g.total++;
    if (t.completed) {
      g.completed++;
      continue;
    }
    const due = parseDateOnly(t.scheduled_date);
    const daysOverdue =
      due && due < today
        ? Math.floor((today.getTime() - due.getTime()) / 86400000)
        : 0;
    g.active.push({
      id: t.id,
      title: t.title,
      status: (t.status as TaskStatusLite) ?? "todo",
      completed: t.completed,
      daysOverdue,
    });
  }
  return [...groups.values()].filter((g) => g.active.length > 0);
}

export interface UpcomingDeliverable {
  id: string;
  title: string;
  due: Date;
}

/**
 * Tasks with due_date within the next 7 days (incl. today), excluding overdue & completed.
 */
export function getClientUpcomingDeliverables(
  tasks: Task[],
  subProjectIds: string[],
  now: Date = new Date(),
): UpcomingDeliverable[] {
  const projectSet = new Set(subProjectIds);
  const today = startOfDay(now);
  const in7Days = new Date(today);
  in7Days.setDate(in7Days.getDate() + 7);
  const out: UpcomingDeliverable[] = [];
  for (const t of tasks) {
    if (!t.project_id || t.archived || t.completed) continue;
    if (!projectSet.has(t.project_id)) continue;
    const due = parseDateOnly(t.scheduled_date);
    if (!due) continue;
    if (due >= today && due <= in7Days) {
      out.push({ id: t.id, title: t.title, due });
    }
  }
  return out.sort((a, b) => a.due.getTime() - b.due.getTime());
}

export interface ProjectHours {
  projectId: string;
  seconds: number;
  hours: number; // 1 decimal
}

/**
 * Hours per sub-project for [windowStart, windowEnd). Defaults to current calendar month.
 * Sorted descending; sub-projects with 0 seconds are omitted.
 */
export function getClientHoursByProject(
  timeEntries: TimeEntryLike[],
  tasks: Task[],
  subProjectIds: string[],
  now: Date = new Date(),
  windowStart?: Date,
  windowEnd?: Date,
): ProjectHours[] {
  const start =
    windowStart ?? new Date(now.getFullYear(), now.getMonth(), 1);
  const end =
    windowEnd ?? new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const projectSet = new Set(subProjectIds);
  const taskToProject = new Map<string, string>();
  for (const t of tasks) {
    if (t.project_id && projectSet.has(t.project_id)) {
      taskToProject.set(t.id, t.project_id);
    }
  }
  const totals = new Map<string, number>();
  for (const e of timeEntries) {
    const started = new Date(e.started_at);
    if (started < start || started >= end) continue;
    let pid: string | null = null;
    if (e.project_id && projectSet.has(e.project_id)) pid = e.project_id;
    else if (e.task_id && taskToProject.has(e.task_id))
      pid = taskToProject.get(e.task_id)!;
    if (!pid) continue;
    totals.set(pid, (totals.get(pid) ?? 0) + (e.duration_seconds ?? 0));
  }
  return [...totals.entries()]
    .filter(([, s]) => s > 0)
    .map(([projectId, seconds]) => ({
      projectId,
      seconds,
      hours: Math.round((seconds / 3600) * 10) / 10,
    }))
    .sort((a, b) => b.seconds - a.seconds);
}

export interface NoteLike {
  id: string;
  title: string;
  project_id: string | null;
  created_at: string;
  updated_at?: string;
  content?: string | null;
  archived?: boolean;
}

export interface ClientNotePreview {
  id: string;
  title: string;
  projectId: string;
  snippet: string;
  updatedAt: Date;
  checklistCount: number;
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function countChecklistItems(html: string): number {
  const m = html.match(/data-type=["']taskItem["']/g);
  return m ? m.length : 0;
}

/**
 * Notes for a client (across its sub-projects), most recently updated first.
 * Respects an optional [windowStart, windowEnd) window matching cockpit selector.
 */
export function getClientNotes(
  notes: NoteLike[],
  subProjectIds: string[],
  windowStart?: Date,
  windowEnd?: Date,
  limit = 6,
): { items: ClientNotePreview[]; total: number } {
  const projectSet = new Set(subProjectIds);
  const filtered: ClientNotePreview[] = [];
  for (const n of notes) {
    if (n.archived) continue;
    if (!n.project_id || !projectSet.has(n.project_id)) continue;
    const updatedRaw = n.updated_at ?? n.created_at;
    const updatedAt = new Date(updatedRaw);
    if (windowStart && updatedAt < windowStart) continue;
    if (windowEnd && updatedAt >= windowEnd) continue;
    const html = n.content ?? "";
    const text = stripHtml(html);
    const snippet = text.length > 150 ? `${text.slice(0, 150)}…` : text;
    filtered.push({
      id: n.id,
      title: (n.title || "").trim() || "Untitled",
      projectId: n.project_id,
      snippet,
      updatedAt,
      checklistCount: countChecklistItems(html),
    });
  }
  filtered.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  return { items: filtered.slice(0, limit), total: filtered.length };
}

export type ActivityKind = "task_completed" | "note_created" | "time_logged";

export interface ActivityEvent {
  id: string;
  kind: ActivityKind;
  at: Date;
  /** Display text, already formatted. */
  text: string;
  /** Navigation targets (only the relevant one is set). */
  taskId?: string | null;
  noteId?: string | null;
  projectId?: string | null;
}

/**
 * Last N activity events scoped to this client (default 5), most recent first.
 * Optional [windowStart, windowEnd) limits which events are considered.
 */
export function getClientRecentActivity(
  tasks: Task[],
  notes: NoteLike[],
  timeEntries: TimeEntryLike[],
  subProjectIds: string[],
  projectNames: Map<string, string>,
  limit = 5,
  windowStart?: Date,
  windowEnd?: Date,
): ActivityEvent[] {
  const projectSet = new Set(subProjectIds);
  const events: ActivityEvent[] = [];
  const inWindow = (d: Date) => {
    if (windowStart && d < windowStart) return false;
    if (windowEnd && d >= windowEnd) return false;
    return true;
  };

  for (const t of tasks) {
    if (!t.project_id || !projectSet.has(t.project_id)) continue;
    if (!t.completed || !t.completed_at) continue;
    const at = new Date(t.completed_at);
    if (!inWindow(at)) continue;
    events.push({
      id: `task-${t.id}`,
      kind: "task_completed",
      at,
      text: `${t.title} completed`,
      taskId: t.id,
    });
  }

  for (const n of notes) {
    if (n.archived) continue;
    if (!n.project_id || !projectSet.has(n.project_id)) continue;
    const at = new Date(n.created_at);
    if (!inWindow(at)) continue;
    const title = (n.title || "").trim();
    const snippet = title.length > 30 ? `${title.slice(0, 30)}…` : title || "Untitled";
    events.push({
      id: `note-${n.id}`,
      kind: "note_created",
      at,
      text: `Note added — ${snippet}`,
      noteId: n.id,
      projectId: n.project_id,
    });
  }

  const taskToProject = new Map<string, string>();
  for (const t of tasks) {
    if (t.project_id && projectSet.has(t.project_id)) taskToProject.set(t.id, t.project_id);
  }

  for (const e of timeEntries) {
    const secs = e.duration_seconds ?? 0;
    if (secs < 30 * 60) continue;
    const at = new Date(e.started_at);
    if (!inWindow(at)) continue;
    let pid: string | null = null;
    if (e.project_id && projectSet.has(e.project_id)) pid = e.project_id;
    else if (e.task_id && taskToProject.has(e.task_id)) pid = taskToProject.get(e.task_id)!;
    if (!pid) continue;
    const projectName = projectNames.get(pid) ?? "project";
    events.push({
      id: `time-${e.task_id ?? pid}-${e.started_at}`,
      kind: "time_logged",
      at,
      text: `${formatHm(secs)} tracked on ${projectName}`,
      taskId: e.task_id ?? null,
      projectId: pid,
    });
  }

  return events
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, limit);
}
