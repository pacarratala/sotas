import { supabase } from "@/integrations/supabase/client";

export type TemplatePriority = "low" | "medium" | "high";
export type TemplateDefaultStatus = "todo" | "on_hold" | "in_progress";

export interface TemplateTaskRow {
  id: string;
  template_id: string;
  title: string;
  description: string | null;
  priority: TemplatePriority;
  default_status: TemplateDefaultStatus;
  due_offset_days: number;
  sub_project_label: string | null;
  sort_order: number;
}

export interface TemplateTaskChecklistItemRow {
  id: string;
  template_task_id: string;
  title: string;
  sort_order: number;
}

export interface ApplicationTaskPreview {
  id: string; // source template_task id
  title: string;

  description: string | null;
  priority: TemplatePriority;
  priority_value: number; // 1/2/3 numeric used by tasks table
  default_status: TemplateDefaultStatus;
  due_offset_days: number;
  scheduled_date: string; // YYYY-MM-DD
  sub_project_label: string | null;
  sort_order: number;
  checklistItemCount: number;
}

export interface ApplicationPreview {
  newSubProjects: string[];
  reusedSubProjects: string[];
  tasks: ApplicationTaskPreview[];
  checklistItemsTotal: number;
}

export type ApplyTarget =
  | { kind: "new"; name: string; color: string; workspace: string }
  | { kind: "existing"; clientId: string };

const PRIORITY_TO_NUMERIC: Record<TemplatePriority, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

/** Format a Date → YYYY-MM-DD using local timezone. */
function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Add `days` to anchor (local TZ) and return YYYY-MM-DD. */
export function offsetDate(anchor: Date, days: number): string {
  const next = new Date(anchor);
  next.setHours(0, 0, 0, 0);
  next.setDate(next.getDate() + days);
  return toLocalDateString(next);
}

async function fetchTemplateTasks(templateId: string): Promise<TemplateTaskRow[]> {
  const { data, error } = await supabase
    .from("template_tasks")
    .select("*")
    .eq("template_id", templateId)
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data ?? []) as TemplateTaskRow[];
}

async function fetchTemplateChecklistItemsByTask(
  templateTaskIds: string[],
): Promise<Map<string, TemplateTaskChecklistItemRow[]>> {
  const map = new Map<string, TemplateTaskChecklistItemRow[]>();
  if (templateTaskIds.length === 0) return map;
  const { data, error } = await (supabase as any)
    .from("template_task_checklist_items")
    .select("*")
    .in("template_task_id", templateTaskIds)
    .order("sort_order", { ascending: true });
  if (error) throw error;
  for (const row of (data ?? []) as TemplateTaskChecklistItemRow[]) {
    const arr = map.get(row.template_task_id) ?? [];
    arr.push(row);
    map.set(row.template_task_id, arr);
  }
  return map;
}

async function fetchExistingSubProjects(
  clientId: string,
): Promise<{ id: string; name: string }[]> {
  const { data, error } = await supabase
    .from("projects")
    .select("id, name")
    .eq("parent_id", clientId)
    .eq("archived", false);
  if (error) throw error;
  return (data ?? []).map((p) => ({ id: p.id as string, name: p.name as string }));
}

/**
 * Compute a preview of what will be created when applying the template.
 * Does not write to the database.
 */
export async function previewTemplateApplication(
  templateId: string,
  target: ApplyTarget,
  anchorDate: Date,
): Promise<ApplicationPreview> {
  const rows = await fetchTemplateTasks(templateId);
  const checklistByTaskId = await fetchTemplateChecklistItemsByTask(
    rows.map((r) => r.id),
  );

  let checklistItemsTotal = 0;
  const tasks: ApplicationTaskPreview[] = rows.map((r) => {
    const count = checklistByTaskId.get(r.id)?.length ?? 0;
    checklistItemsTotal += count;
    return {
      id: r.id,
      title: r.title,

      description: r.description,
      priority: r.priority,
      priority_value: PRIORITY_TO_NUMERIC[r.priority] ?? 0,
      default_status: r.default_status,
      due_offset_days: r.due_offset_days,
      scheduled_date: offsetDate(anchorDate, r.due_offset_days),
      sub_project_label: r.sub_project_label,
      sort_order: r.sort_order,
      checklistItemCount: count,
    };
  });

  const distinctLabels = Array.from(
    new Set(
      rows
        .map((r) => r.sub_project_label?.trim())
        .filter((l): l is string => !!l),
    ),
  );

  let reused: string[] = [];
  let toCreate: string[] = distinctLabels;

  if (target.kind === "existing") {
    const existing = await fetchExistingSubProjects(target.clientId);
    const existingNames = new Set(existing.map((p) => p.name.toLowerCase()));
    reused = distinctLabels.filter((l) => existingNames.has(l.toLowerCase()));
    toCreate = distinctLabels.filter((l) => !existingNames.has(l.toLowerCase()));
  }

  return { newSubProjects: toCreate, reusedSubProjects: reused, tasks, checklistItemsTotal };
}

interface RollbackTracker {
  projectIds: string[];
  taskIds: string[];
}

async function rollback(tracker: RollbackTracker) {
  if (tracker.taskIds.length > 0) {
    await supabase.from("tasks").delete().in("id", tracker.taskIds);
  }
  if (tracker.projectIds.length > 0) {
    await supabase.from("projects").delete().in("id", tracker.projectIds);
  }
}

export interface TaskCustomization {
  include?: boolean;
  title?: string;
  description?: string | null;
  due_offset_days?: number;
  sub_project_label?: string | null;
}

export interface AdditionalTask {
  title: string;
  description?: string | null;
  sub_project_label?: string | null;
  due_offset_days?: number;
  priority?: TemplatePriority;
  default_status?: TemplateDefaultStatus;
}

export interface ApplyCustomizations {
  /** Keyed by the original template task's id. Missing entries = no override. */
  perTask?: Record<string, TaskCustomization>;
  /** Extra one-shot tasks to append to this application only. */
  additional?: AdditionalTask[];
}

export interface AppliedSummary {
  clientId: string;
  clientName: string;
  clientCreated: boolean;
  createdTaskIds: string[];
  createdSubProjectIds: string[];
}

/**
 * Apply the template, creating the necessary projects/sub-projects and tasks.
 * On any failure, rolls back everything created during this call.
 */
export async function applyTemplate(
  templateId: string,
  target: ApplyTarget,
  anchorDate: Date,
  customizations?: ApplyCustomizations,
): Promise<{
  clientId: string;
  createdTasksCount: number;
  wasCustomized: boolean;
  applied: AppliedSummary;
}> {
  const { data: authData } = await supabase.auth.getUser();
  const userId = authData.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const perTask = customizations?.perTask ?? {};
  const additional = customizations?.additional ?? [];
  const wasCustomized =
    Object.keys(perTask).length > 0 || additional.length > 0;

  const tracker: RollbackTracker = { projectIds: [], taskIds: [] };



  try {
    const rows = await fetchTemplateTasks(templateId);

    // 1. Resolve client (root project)
    let clientId: string;
    let clientName = "";
    let clientCreated = false;
    let workspace: string;
    let teamId: string | null = null;
    const createdSubProjectIds: string[] = [];

    if (target.kind === "new") {
      const trimmedName = target.name.trim().slice(0, 60);
      if (!trimmedName) throw new Error("Client name cannot be empty");
      workspace = target.workspace.toLowerCase();

      // Compute next position
      const { data: posRows } = await supabase
        .from("projects")
        .select("position")
        .order("position", { ascending: false })
        .limit(1);
      const nextPos = ((posRows?.[0]?.position as number | undefined) ?? 0) + 1;

      const { data: created, error } = await supabase
        .from("projects")
        .insert({
          user_id: userId,
          name: trimmedName,
          color: target.color,
          icon: "project",
          position: nextPos,
          parent_id: null,
          workspace,
          team_id: null,
        })
        .select("id, name, workspace, team_id")
        .single();
      if (error || !created) throw error ?? new Error("Failed to create client");
      clientId = created.id as string;
      clientName = (created.name as string) ?? trimmedName;
      clientCreated = true;
      tracker.projectIds.push(clientId);
      workspace = (created.workspace as string) ?? workspace;
      teamId = (created.team_id as string | null) ?? null;
    } else {
      const { data: existing, error } = await supabase
        .from("projects")
        .select("id, name, workspace, team_id")
        .eq("id", target.clientId)
        .single();
      if (error || !existing) throw error ?? new Error("Client not found");
      clientId = existing.id as string;
      clientName = (existing.name as string) ?? "";
      workspace = (existing.workspace as string) ?? "personal";
      teamId = (existing.team_id as string | null) ?? null;
    }


    // Apply per-task customizations: filter excluded, override fields.
    type EffectiveRow = {
      sourceId: string | null; // null = additional task
      title: string;
      description: string | null;
      priority: TemplatePriority;
      default_status: TemplateDefaultStatus;
      due_offset_days: number;
      sub_project_label: string | null;
      sort_order: number;
    };

    const effective: EffectiveRow[] = [];
    rows.forEach((r) => {
      const c = perTask[r.id];
      if (c?.include === false) return;
      effective.push({
        sourceId: r.id,
        title: (c?.title ?? r.title).slice(0, 500),
        description: c?.description !== undefined ? c.description : r.description,
        priority: r.priority,
        default_status: r.default_status,
        due_offset_days: c?.due_offset_days ?? r.due_offset_days,
        sub_project_label:
          c?.sub_project_label !== undefined
            ? (c.sub_project_label?.trim() || null)
            : r.sub_project_label,
        sort_order: r.sort_order,
      });
    });
    additional.forEach((a, i) => {
      effective.push({
        sourceId: null,
        title: a.title.slice(0, 500),
        description: a.description ?? null,
        priority: a.priority ?? "medium",
        default_status: a.default_status ?? "todo",
        due_offset_days: a.due_offset_days ?? 0,
        sub_project_label: a.sub_project_label?.trim() || null,
        sort_order: 9000 + i,
      });
    });

    // 2. Resolve sub-projects: build map of label → project id
    const distinctLabels = Array.from(
      new Set(
        effective
          .map((r) => r.sub_project_label?.trim())
          .filter((l): l is string => !!l),
      ),
    );

    const labelToId = new Map<string, string>();

    if (distinctLabels.length > 0) {
      // Fetch existing children
      const existingChildren = await fetchExistingSubProjects(clientId);
      for (const child of existingChildren) {
        labelToId.set(child.name.toLowerCase(), child.id);
      }

      // Get a starting position for new sub-projects
      const { data: posRows } = await supabase
        .from("projects")
        .select("position")
        .eq("parent_id", clientId)
        .order("position", { ascending: false })
        .limit(1);
      let nextChildPos = ((posRows?.[0]?.position as number | undefined) ?? 0) + 1;

      // Insert missing labels
      const toCreate = distinctLabels.filter(
        (l) => !labelToId.has(l.toLowerCase()),
      );
      if (toCreate.length > 0) {
        const rowsToInsert = toCreate.map((label) => ({
          user_id: userId,
          name: label,
          color: "#CBD5E1",
          icon: "folder",
          position: nextChildPos++,
          parent_id: clientId,
          workspace,
          team_id: teamId,
        }));
        const { data: inserted, error } = await supabase
          .from("projects")
          .insert(rowsToInsert)
          .select("id, name");
        if (error || !inserted) throw error ?? new Error("Failed to create sub-projects");
        for (const row of inserted) {
          tracker.projectIds.push(row.id as string);
          createdSubProjectIds.push(row.id as string);
          labelToId.set((row.name as string).toLowerCase(), row.id as string);
        }
      }
    }

    // 3. Insert all tasks
    const taskRows = effective.map((r) => {
      const subId = r.sub_project_label
        ? labelToId.get(r.sub_project_label.trim().toLowerCase())
        : null;
      const project_id = subId ?? clientId;
      return {
        user_id: userId,
        title: r.title,
        description: r.description,
        bucket: "inbox" as const,
        project_id,
        scheduled_date: offsetDate(anchorDate, r.due_offset_days),
        priority: PRIORITY_TO_NUMERIC[r.priority] ?? 0,
        status: r.default_status,
        workspace,
        team_id: teamId,
        position: r.sort_order,
      };
    });

    if (taskRows.length > 0) {
      const { data: insertedTasks, error } = await supabase
        .from("tasks")
        .insert(taskRows)
        .select("id");
      if (error || !insertedTasks) throw error ?? new Error("Failed to create tasks");
      for (const t of insertedTasks) tracker.taskIds.push(t.id as string);

      // 4. Copy checklist items only for tasks that originated from a template row.
      const sourceIds = effective
        .map((r) => r.sourceId)
        .filter((id): id is string => !!id);
      const checklistByTaskId = await fetchTemplateChecklistItemsByTask(sourceIds);
      const checklistRows: Array<{
        task_id: string;
        title: string;
        sort_order: number;
        is_done: boolean;
      }> = [];
      effective.forEach((r, idx) => {
        if (!r.sourceId) return;
        const items = checklistByTaskId.get(r.sourceId) ?? [];
        const realTaskId = insertedTasks[idx]?.id as string | undefined;
        if (!realTaskId) return;
        for (const it of items) {
          checklistRows.push({
            task_id: realTaskId,
            title: it.title.slice(0, 200),
            sort_order: it.sort_order,
            is_done: false,
          });
        }
      });
      if (checklistRows.length > 0) {
        const { error: clErr } = await (supabase as any)
          .from("task_checklist_items")
          .insert(checklistRows);
        if (clErr) throw clErr;
      }
    }

    // Bump usage stats (fire-and-forget — failure here must not poison the apply).
    void supabase.rpc("increment_template_usage" as any, { p_template_id: templateId });

    return {
      clientId,
      createdTasksCount: taskRows.length,
      wasCustomized,
      applied: {
        clientId,
        clientName,
        clientCreated,
        createdTaskIds: [...tracker.taskIds],
        createdSubProjectIds,
      },
    };


  } catch (err) {
    // Best-effort rollback (Supabase JS has no transactions over REST)
    await rollback(tracker).catch((e) => {
      console.error("Rollback partially failed:", e);
    });
    throw err;
  }
}

/**
 * Undo a previous template application by deleting created tasks, sub-projects
 * and (when the client was created by the apply) the client itself.
 * Each step is best-effort; the first error is surfaced after attempting all.
 */
export async function undoTemplateApplication(
  applied: AppliedSummary,
): Promise<void> {
  let firstError: unknown = null;

  if (applied.createdTaskIds.length > 0) {
    const { error } = await supabase
      .from("tasks")
      .delete()
      .in("id", applied.createdTaskIds);
    if (error) firstError = firstError ?? error;
  }

  if (applied.createdSubProjectIds.length > 0) {
    const { error } = await supabase
      .from("projects")
      .delete()
      .in("id", applied.createdSubProjectIds);
    if (error) firstError = firstError ?? error;
  }

  if (applied.clientCreated && applied.clientId) {
    const { error } = await supabase
      .from("projects")
      .delete()
      .eq("id", applied.clientId);
    if (error) firstError = firstError ?? error;
  }

  if (firstError) throw firstError;
}

