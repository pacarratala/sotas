import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface TaskAttachment {
  id: string;
  task_id: string;
  file_path: string;
  file_name: string;
  mime_type: string | null;
  file_size: number | null;
  created_at: string;
}

const BUCKET = "task-attachments";

export function useTaskAttachments(taskId: string | null, userId: string | null) {
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const refresh = useCallback(async () => {
    if (!taskId || !userId) { setAttachments([]); return; }
    setLoading(true);
    const { data } = await supabase
      .from("task_attachments")
      .select("*")
      .eq("task_id", taskId)
      .order("created_at", { ascending: false });
    setAttachments((data as TaskAttachment[]) ?? []);
    setLoading(false);
  }, [taskId, userId]);

  useEffect(() => { refresh(); }, [refresh]);

  const uploadFile = useCallback(async (file: File) => {
    if (!taskId || !userId) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() ?? "bin";
      const path = `${userId}/${taskId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, {
        contentType: file.type,
        upsert: false,
      });
      if (upErr) throw upErr;
      const { data, error } = await supabase
        .from("task_attachments")
        .insert({
          task_id: taskId,
          user_id: userId,
          file_path: path,
          file_name: file.name,
          mime_type: file.type || null,
          file_size: file.size,
        })
        .select("*")
        .single();
      if (!error && data) setAttachments((prev) => [data as TaskAttachment, ...prev]);
    } finally {
      setUploading(false);
    }
  }, [taskId, userId]);

  const downloadUrl = useCallback(async (path: string) => {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
    return data?.signedUrl ?? null;
  }, []);

  const removeAttachment = useCallback(async (att: TaskAttachment) => {
    setAttachments((prev) => prev.filter((a) => a.id !== att.id));
    await supabase.storage.from(BUCKET).remove([att.file_path]);
    await supabase.from("task_attachments").delete().eq("id", att.id);
  }, []);

  return { attachments, loading, uploading, uploadFile, removeAttachment, downloadUrl };
}
