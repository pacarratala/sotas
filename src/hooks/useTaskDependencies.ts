import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface TaskDependency {
  id: string;
  task_id: string;
  depends_on_task_id: string;
  created_at: string;
}

export function useTaskDependencies(taskId: string | null, userId: string | null) {
  const [deps, setDeps] = useState<TaskDependency[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!taskId || !userId) { setDeps([]); return; }
    setLoading(true);
    const { data } = await supabase
      .from("task_dependencies")
      .select("*")
      .eq("task_id", taskId);
    setDeps((data as TaskDependency[]) ?? []);
    setLoading(false);
  }, [taskId, userId]);

  useEffect(() => { refresh(); }, [refresh]);

  const addDependency = useCallback(async (dependsOn: string) => {
    if (!taskId || !userId || dependsOn === taskId) return;
    const { data, error } = await supabase
      .from("task_dependencies")
      .insert({ task_id: taskId, depends_on_task_id: dependsOn, user_id: userId })
      .select("*")
      .single();
    if (!error && data) setDeps((prev) => [...prev, data as TaskDependency]);
  }, [taskId, userId]);

  const removeDependency = useCallback(async (id: string) => {
    setDeps((prev) => prev.filter((d) => d.id !== id));
    await supabase.from("task_dependencies").delete().eq("id", id);
  }, []);

  return { deps, loading, addDependency, removeDependency, refresh };
}
