import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface TaskHistoryEntry {
  id: string;
  task_id: string;
  user_id: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

export function useTaskHistory(taskId: string | null) {
  const [entries, setEntries] = useState<TaskHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!taskId) {
      setEntries([]);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("task_history")
      .select("*")
      .eq("task_id", taskId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (!error && data) setEntries(data as TaskHistoryEntry[]);
    setLoading(false);
  }, [taskId]);

  useEffect(() => {
    refresh();
    if (!taskId) return;
    const channel = supabase
      .channel(`task-history-${taskId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "task_history", filter: `task_id=eq.${taskId}` },
        () => refresh()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [taskId, refresh]);

  return { entries, loading, refresh };
}
