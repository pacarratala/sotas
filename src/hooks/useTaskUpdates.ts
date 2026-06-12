import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface TaskUpdate {
  id: string;
  task_id: string;
  user_id: string;
  body: string;
  progress: number | null;
  created_at: string;
  updated_at: string;
}

const MAX_LEN = 280;
const sanitize = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

export function useTaskUpdates(taskId: string | null, userId: string | null) {
  const [updates, setUpdates] = useState<TaskUpdate[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!taskId) {
      setUpdates([]);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("task_updates")
      .select("*")
      .eq("task_id", taskId)
      .order("created_at", { ascending: false });
    if (!error && data) setUpdates(data as TaskUpdate[]);
    setLoading(false);
  }, [taskId]);

  useEffect(() => {
    refresh();
    if (!taskId) return;
    const channel = supabase
      .channel(`task-updates-${taskId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "task_updates", filter: `task_id=eq.${taskId}` },
        () => refresh(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [taskId, refresh]);

  const addUpdate = useCallback(
    async (
      body: string,
      progress: number | null,
    ): Promise<{ error: Error | null }> => {
      if (!taskId || !userId) return { error: new Error("Not ready") };
      const clean = sanitize(body);
      if (!clean) return { error: new Error("Update cannot be empty") };
      if (clean.length > MAX_LEN) return { error: new Error(`Max ${MAX_LEN} characters`) };
      const p =
        progress === null || progress === undefined
          ? null
          : Math.max(0, Math.min(100, Math.round(progress)));
      const { error } = await supabase.from("task_updates").insert({
        task_id: taskId,
        user_id: userId,
        body: clean,
        progress: p,
      });
      if (error) return { error: new Error(error.message) };
      return { error: null };
    },
    [taskId, userId],
  );

  const updateUpdate = useCallback(
    async (
      id: string,
      patch: { body?: string; progress?: number | null },
    ): Promise<{ error: Error | null }> => {
      const payload: { body?: string; progress?: number | null } = {};
      if (patch.body !== undefined) {
        const clean = sanitize(patch.body);
        if (!clean) return { error: new Error("Update cannot be empty") };
        if (clean.length > MAX_LEN) return { error: new Error(`Max ${MAX_LEN} characters`) };
        payload.body = clean;
      }
      if (patch.progress !== undefined) {
        payload.progress =
          patch.progress === null
            ? null
            : Math.max(0, Math.min(100, Math.round(patch.progress)));
      }
      const { error } = await supabase
        .from("task_updates")
        .update(payload as never)
        .eq("id", id);
      if (error) return { error: new Error(error.message) };
      return { error: null };
    },
    [],
  );

  const deleteUpdate = useCallback(async (id: string): Promise<{ error: Error | null }> => {
    const { error } = await supabase.from("task_updates").delete().eq("id", id);
    if (error) return { error: new Error(error.message) };
    return { error: null };
  }, []);

  return { updates, loading, addUpdate, updateUpdate, deleteUpdate, refresh };
}
