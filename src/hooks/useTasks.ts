import { useCallback, useEffect, useMemo } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { offlineQueue } from "@/lib/offlineQueue";
import { addDays, addWeeks, addMonths, format } from "date-fns";
import { useWorkspace } from "@/hooks/useWorkspace";
import type { Bucket } from "@/lib/buckets";
import { DEFAULT_TASK_DURATION_MINUTES } from "@/lib/taskDefaults";

export type Recurrence = "none" | "daily" | "weekly" | "monthly";
export type TaskStatus = "todo" | "on_hold" | "in_progress" | "review" | "done";

export interface Task {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  bucket: Bucket;
  scheduled_date: string | null;
  scheduled_time: string | null;
  duration_minutes: number;
  snoozed_until: string | null;
  priority: number;
  project_id: string | null;
  category_id: string | null;
  completed: boolean;
  completed_at: string | null;
  archived: boolean;
  archived_at: string | null;
  position: number;
  recurrence: Recurrence;
  status: TaskStatus;
  ticket_label: string | null;
  reference_id?: string | null;
  reference_seq?: number | null;
  workspace: string;
  team_id?: string | null;
  assignee_id?: string | null;
  reminder_at: string | null;
  linked_note_id?: string | null;
  source_note_id?: string | null;
  time_spent?: number;
  created_at: string;
  updated_at: string;
}

export const TASKS_KEY = "tasks";

function normalizeWorkspace(workspace?: string | null): string {
  const w = workspace?.toLowerCase() ?? "";
  if (w === "work") return "work";
  if (w.startsWith("ws_")) return w;
  return "personal";
}

async function fetchTasks(userId: string): Promise<Task[]> {
  const { data, error } = await supabase
    .from("tasks")
    .select("*")
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data as Task[]).map((task) => ({
    ...task,
    workspace: normalizeWorkspace(task.workspace),
  }));
}

export function useTasks(userId: string | null) {
  const qc = useQueryClient();
  const queryKey = [TASKS_KEY, userId] as const;
  const { workspace: activeWorkspace, activeTeamId } = useWorkspace();

  const { data: allTasks = [], isLoading: loading } = useQuery({
    queryKey,
    queryFn: () => fetchTasks(userId!),
    enabled: !!userId,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const tasks = useMemo(() => {
    const isCustom = typeof activeWorkspace === "string" && activeWorkspace.startsWith("ws_");
    return allTasks.filter((task) => {
      // Team scope first
      if (activeTeamId === null) {
        if (task.team_id) return false;
      } else {
        if (task.team_id !== activeTeamId) return false;
      }
      // Custom workspace: scope strictly by workspace id
      if (isCustom) return task.workspace === activeWorkspace;
      return true;
    });
  }, [allTasks, activeTeamId, activeWorkspace]);

  // Supabase realtime → invalidate
  useEffect(() => {
    if (!userId) return;
    const channelName = `tasks-rq-${userId}-${Math.random().toString(36).slice(2)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tasks", filter: `user_id=eq.${userId}` },
        () => {
          qc.invalidateQueries({ queryKey: [TASKS_KEY, userId] });
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, qc]);

  // ─── Create ───

  const createMutation = useMutation({
    mutationFn: async (input: {
      title: string;
      bucket: Bucket;
      project_id?: string | null;
      scheduled_date?: string | null;
      scheduled_time?: string | null;
      duration_minutes?: number | null;
      recurrence?: Recurrence;
      workspace?: string;
      status?: TaskStatus;
      priority?: number;
      reminder_at?: string | null;
      source_note_id?: string | null;
    }) => {
      if (!userId) throw new Error("Not authenticated");
      const trimmedTitle = input.title.trim().slice(0, 500);
      if (!trimmedTitle) throw new Error("Title cannot be empty");
      const maxPos = Math.max(0, ...tasks.filter((t) => t.bucket === input.bucket).map((t) => t.position));
      const newId = globalThis.crypto?.randomUUID?.() ?? `tmp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const recurrence = input.recurrence ?? "none";
      const workspace = normalizeWorkspace(
        input.workspace ?? (activeWorkspace !== "all" ? activeWorkspace : "personal")
      );
      const status = input.status ?? "todo";
      const priority = input.priority ?? 0;
      const values = {
        id: newId,
        user_id: userId,
        title: trimmedTitle,
        bucket: input.bucket,
        project_id: input.project_id ?? null,
        scheduled_date: input.scheduled_date ?? null,
        scheduled_time: input.scheduled_time ?? null,
        ...(input.duration_minutes ? { duration_minutes: input.duration_minutes } : {}),
        recurrence,
        position: maxPos + 1,
        workspace,
        team_id: activeTeamId,
        status,
        priority,
        ...(input.reminder_at ? { reminder_at: input.reminder_at } : {}),
        ...(input.source_note_id ? { source_note_id: input.source_note_id } : {}),
        ...(status === "done" ? { completed: true, completed_at: new Date().toISOString() } : {}),
      };

      // Optimistic placeholder
      const nowIso = new Date().toISOString();
      const optimistic: Task = {
        id: newId,
        user_id: userId,
        title: trimmedTitle,
        description: null,
        bucket: input.bucket,
        scheduled_date: input.scheduled_date ?? null,
        scheduled_time: input.scheduled_time ?? null,
        duration_minutes: input.duration_minutes ?? DEFAULT_TASK_DURATION_MINUTES,
        snoozed_until: null,
        priority,
        project_id: input.project_id ?? null,
        category_id: null,
        completed: status === "done",
        completed_at: status === "done" ? nowIso : null,
        archived: false,
        archived_at: null,
        position: maxPos + 1,
        reminder_at: input.reminder_at ?? null,
        recurrence,
        status,
        ticket_label: null,
        reference_id: null,
        reference_seq: null,
        workspace,
        team_id: activeTeamId,
        source_note_id: input.source_note_id ?? null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      // Optimistic cache update
      qc.setQueryData<Task[]>(queryKey, (old = []) => [...old, optimistic]);

      if (!offlineQueue.isOnline()) {
        offlineQueue.enqueue({ kind: "insert", table: "tasks", values });
        return newId;
      }
      const { error } = await supabase.from("tasks").insert(values);
      if (error) {
        console.error(error);
        offlineQueue.enqueue({ kind: "insert", table: "tasks", values });
      }
      return newId;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey });
    },
  });

  const createTask = useCallback(
    async (input: {
      title: string;
      bucket: Bucket;
      project_id?: string | null;
      scheduled_date?: string | null;
      scheduled_time?: string | null;
      duration_minutes?: number | null;
      recurrence?: Recurrence;
      workspace?: string;
      status?: TaskStatus;
      priority?: number;
      reminder_at?: string | null;
      source_note_id?: string | null;
    }) => {
      try {
        return await createMutation.mutateAsync(input);
      } catch {
        return null;
      }
    },
    [createMutation]
  );

  // ─── Update ───

  const updateMutation = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Task> }) => {
      const sanitized = { ...patch };
      if (sanitized.title !== undefined) {
        sanitized.title = sanitized.title.trim().slice(0, 500);
        if (!sanitized.title) throw new Error("Title cannot be empty");
      }
      if (sanitized.description !== undefined && sanitized.description !== null) {
        sanitized.description = sanitized.description.slice(0, 10000);
      }
      if (sanitized.workspace !== undefined) {
        sanitized.workspace = normalizeWorkspace(sanitized.workspace);
      }

      if (!offlineQueue.isOnline()) {
        offlineQueue.enqueue({
          kind: "update",
          table: "tasks",
          values: sanitized as Record<string, unknown>,
          eq: { column: "id", value: id },
        });
        return { id, patch: sanitized };
      }

      const { error } = await supabase.from("tasks").update(sanitized).eq("id", id);
      if (error) {
        console.error(error);
        offlineQueue.enqueue({
          kind: "update",
          table: "tasks",
          values: sanitized as Record<string, unknown>,
          eq: { column: "id", value: id },
        });
      }
      return { id, patch: sanitized };
    },
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey });
      const prev = qc.getQueryData<Task[]>(queryKey);
      const sanitized = { ...patch };
      if (sanitized.title !== undefined) {
        sanitized.title = sanitized.title.trim().slice(0, 500);
      }
      if (sanitized.description !== undefined && sanitized.description !== null) {
        sanitized.description = sanitized.description.slice(0, 10000);
      }
      if (sanitized.workspace !== undefined) {
        sanitized.workspace = normalizeWorkspace(sanitized.workspace);
      }
      qc.setQueryData<Task[]>(queryKey, (old = []) =>
        old.map((t) => (t.id === id ? { ...t, ...sanitized } : t))
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKey, ctx.prev);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey });
    },
  });

  const updateTask = useCallback(
    async (id: string, patch: Partial<Task>): Promise<{ error: Error | null }> => {
      try {
        await updateMutation.mutateAsync({ id, patch });
        return { error: null };
      } catch (e) {
        return { error: e instanceof Error ? e : new Error("Unknown error") };
      }
    },
    [updateMutation]
  );

  // ─── Delete ───

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!offlineQueue.isOnline()) {
        offlineQueue.enqueue({ kind: "delete", table: "tasks", eq: { column: "id", value: id } });
        return;
      }
      const { error } = await supabase.from("tasks").delete().eq("id", id);
      if (error) {
        console.error(error);
        offlineQueue.enqueue({ kind: "delete", table: "tasks", eq: { column: "id", value: id } });
      }
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey });
      const prev = qc.getQueryData<Task[]>(queryKey);
      qc.setQueryData<Task[]>(queryKey, (old = []) => old.filter((t) => t.id !== id));
      return { prev };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKey, ctx.prev);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey });
    },
  });

  const deleteTask = useCallback(
    async (id: string) => {
      try {
        await deleteMutation.mutateAsync(id);
      } catch (error) {
        console.error("deleteTask error:", error);
      }
    },
    [deleteMutation]
  );

  // ─── Higher-level actions ───

  const toggleComplete = useCallback(
    async (task: Task) => {
      const completing = !task.completed;
      await updateTask(task.id, {
        completed: completing,
        completed_at: completing ? new Date().toISOString() : null,
      });

      if (completing && task.recurrence !== "none" && task.scheduled_date) {
        const baseDate = new Date(task.scheduled_date);
        let nextDate: Date;
        switch (task.recurrence) {
          case "daily":
            nextDate = addDays(baseDate, 1);
            break;
          case "weekly":
            nextDate = addWeeks(baseDate, 1);
            break;
          case "monthly":
            nextDate = addMonths(baseDate, 1);
            break;
          default:
            return;
        }
        await createTask({
          title: task.title,
          bucket: task.bucket,
          project_id: task.project_id,
          scheduled_date: format(nextDate, "yyyy-MM-dd"),
          scheduled_time: task.scheduled_time,
          duration_minutes: task.duration_minutes,
          recurrence: task.recurrence,
          workspace: task.workspace,
        });
      }
    },
    [updateTask, createTask]
  );

  const moveTaskToBucket = useCallback(
    async (id: string, bucket: Bucket) => {
      const maxPos = Math.max(0, ...tasks.filter((t) => t.bucket === bucket).map((t) => t.position));
      await updateTask(id, { bucket, position: maxPos + 1 });
    },
    [tasks, updateTask]
  );

  const scheduleTask = useCallback(
    async (id: string, date: string, time: string | null = null) => {
      await updateTask(id, {
        bucket: "today",
        scheduled_date: date,
        scheduled_time: time,
      });
    },
    [updateTask]
  );

  const snoozeTask = useCallback(
    async (id: string, until: string) => {
      await updateTask(id, { snoozed_until: until });
    },
    [updateTask]
  );

  const archiveTask = useCallback(
    async (id: string) => {
      await updateTask(id, { archived: true, archived_at: new Date().toISOString() });
    },
    [updateTask]
  );

  const unarchiveTask = useCallback(
    async (id: string) => {
      await updateTask(id, { archived: false, archived_at: null });
    },
    [updateTask]
  );

  const refresh = useCallback(() => {
    qc.invalidateQueries({ queryKey });
  }, [qc, queryKey]);

  return {
    tasks,
    loading,
    createTask,
    updateTask,
    deleteTask,
    toggleComplete,
    moveTaskToBucket,
    scheduleTask,
    snoozeTask,
    archiveTask,
    unarchiveTask,
    refresh,
  };
}
