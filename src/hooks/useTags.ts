import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface Tag {
  id: string;
  name: string;
  color: string;
  user_id: string;
}

export interface TaskTag {
  id: string;
  task_id: string;
  tag_id: string;
}

export function useTags(userId: string | null) {
  const [tags, setTags] = useState<Tag[]>([]);
  const [taskTags, setTaskTags] = useState<TaskTag[]>([]);

  const fetchTags = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase.from("tags").select("*").eq("user_id", userId);
    if (data) setTags(data);
  }, [userId]);

  const fetchTaskTags = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase.from("task_tags").select("*").eq("user_id", userId);
    if (data) setTaskTags(data);
  }, [userId]);

  useEffect(() => {
    fetchTags();
    fetchTaskTags();
  }, [fetchTags, fetchTaskTags]);

  const createTag = useCallback(async (name: string, color: string) => {
    if (!userId) return null;
    const trimmedName = name.trim().slice(0, 50);
    if (!trimmedName) return null;
    const { data, error } = await supabase
      .from("tags")
      .insert({ name: trimmedName, color, user_id: userId })
      .select()
      .single();
    if (data) setTags((prev) => [...prev, data]);
    return { data, error };
  }, [userId]);

  const deleteTag = useCallback(async (tagId: string) => {
    await supabase.from("task_tags").delete().eq("tag_id", tagId);
    await supabase.from("tags").delete().eq("id", tagId);
    setTags((prev) => prev.filter((t) => t.id !== tagId));
    setTaskTags((prev) => prev.filter((tt) => tt.tag_id !== tagId));
  }, []);

  const addTagToTask = useCallback(async (taskId: string, tagId: string) => {
    if (!userId) return;
    const { data } = await supabase
      .from("task_tags")
      .insert({ task_id: taskId, tag_id: tagId, user_id: userId })
      .select()
      .single();
    if (data) setTaskTags((prev) => [...prev, data]);
  }, [userId]);

  const removeTagFromTask = useCallback(async (taskId: string, tagId: string) => {
    await supabase.from("task_tags").delete().eq("task_id", taskId).eq("tag_id", tagId);
    setTaskTags((prev) => prev.filter((tt) => !(tt.task_id === taskId && tt.tag_id === tagId)));
  }, []);

  const getTagsForTask = useCallback((taskId: string) => {
    const tagIds = taskTags.filter((tt) => tt.task_id === taskId).map((tt) => tt.tag_id);
    return tags.filter((t) => tagIds.includes(t.id));
  }, [tags, taskTags]);

  return { tags, taskTags, createTag, deleteTag, addTagToTask, removeTagFromTask, getTagsForTask, refetch: () => { fetchTags(); fetchTaskTags(); } };
}
