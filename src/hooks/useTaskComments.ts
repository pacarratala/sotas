import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface TaskComment {
  id: string;
  task_id: string;
  user_id: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export function useTaskComments(taskId: string | null, userId: string | null) {
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!taskId) {
      setComments([]);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("task_comments")
      .select("*")
      .eq("task_id", taskId)
      .order("created_at", { ascending: true });
    if (!error && data) setComments(data as TaskComment[]);
    setLoading(false);
  }, [taskId]);

  useEffect(() => {
    refresh();
    if (!taskId) return;
    const channel = supabase
      .channel(`task-comments-${taskId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "task_comments", filter: `task_id=eq.${taskId}` },
        () => refresh()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [taskId, refresh]);

  const addComment = useCallback(
    async (body: string): Promise<{ error: Error | null }> => {
      if (!taskId || !userId) return { error: new Error("Not ready") };
      const trimmed = body.trim();
      if (!trimmed) return { error: new Error("Comment cannot be empty") };
      if (trimmed.length > 2000) return { error: new Error("Comment is too long (max 2000)") };
      const { error } = await supabase.from("task_comments").insert({
        task_id: taskId,
        user_id: userId,
        body: trimmed,
      });
      if (error) return { error: new Error(error.message) };
      return { error: null };
    },
    [taskId, userId]
  );

  const updateComment = useCallback(
    async (id: string, body: string): Promise<{ error: Error | null }> => {
      const trimmed = body.trim();
      if (!trimmed) return { error: new Error("Comment cannot be empty") };
      if (trimmed.length > 2000) return { error: new Error("Comment is too long (max 2000)") };
      const { error } = await supabase
        .from("task_comments")
        .update({ body: trimmed })
        .eq("id", id);
      if (error) return { error: new Error(error.message) };
      return { error: null };
    },
    []
  );

  const deleteComment = useCallback(async (id: string): Promise<{ error: Error | null }> => {
    const { error } = await supabase.from("task_comments").delete().eq("id", id);
    if (error) return { error: new Error(error.message) };
    return { error: null };
  }, []);

  return { comments, loading, addComment, updateComment, deleteComment, refresh };
}
