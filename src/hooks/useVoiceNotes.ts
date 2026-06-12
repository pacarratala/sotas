import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface VoiceNote {
  id: string;
  task_id: string;
  user_id: string;
  file_path: string;
  duration_seconds: number;
  created_at: string;
  transcript?: string | null;
  read_at?: string | null;
}

export function useVoiceNotes(taskId: string | null, userId: string | null) {
  const [notes, setNotes] = useState<VoiceNote[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!taskId || !userId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("voice_notes")
      .select("*")
      .eq("task_id", taskId)
      .order("created_at", { ascending: true });
    if (!error && data) setNotes(data as VoiceNote[]);
    setLoading(false);
  }, [taskId, userId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const upload = useCallback(
    async (blob: Blob, durationSeconds: number) => {
      if (!taskId || !userId) return null;
      const fileName = `${userId}/${taskId}_${Date.now()}.webm`;

      const { error: uploadError } = await supabase.storage
        .from("voice-recordings")
        .upload(fileName, blob, { contentType: "audio/webm" });
      if (uploadError) {
        console.error("Upload error:", uploadError);
        return null;
      }

      const { data, error } = await supabase
        .from("voice_notes")
        .insert({
          task_id: taskId,
          user_id: userId,
          file_path: fileName,
          duration_seconds: Math.round(durationSeconds),
        })
        .select()
        .single();

      if (error) {
        console.error("Insert error:", error);
        return null;
      }
      setNotes((prev) => [...prev, data as VoiceNote]);
      return data as VoiceNote;
    },
    [taskId, userId]
  );

  const remove = useCallback(async (note: VoiceNote) => {
    setNotes((prev) => prev.filter((n) => n.id !== note.id));
    await supabase.storage.from("voice-recordings").remove([note.file_path]);
    await supabase.from("voice_notes").delete().eq("id", note.id);
  }, []);

  const transcribe = useCallback(
    async (noteId: string) => {
      const { data, error } = await supabase.functions.invoke("transcribe-voice", {
        body: { voice_note_id: noteId },
      });
      if (error) {
        console.error("Transcribe error:", error);
        throw error;
      }
      const transcript = data?.transcript ?? "";
      setNotes((prev) =>
        prev.map((n) => (n.id === noteId ? { ...n, transcript } : n))
      );
      return transcript as string;
    },
    []
  );

  const getUrl = useCallback(async (filePath: string): Promise<string | null> => {
    const { data, error } = await supabase.storage
      .from("voice-recordings")
      .createSignedUrl(filePath, 3600);
    if (error) {
      console.error("Signed URL error:", error);
      return null;
    }
    return data.signedUrl;
  }, []);

  const markAllRead = useCallback(async () => {
    if (!taskId || !userId) return;
    const unreadIds = notes.filter((n) => !n.read_at).map((n) => n.id);
    if (unreadIds.length === 0) return;
    const now = new Date().toISOString();
    setNotes((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: now })));
    await supabase.from("voice_notes").update({ read_at: now }).in("id", unreadIds);
  }, [taskId, userId, notes]);

  return { notes, loading, upload, remove, getUrl, transcribe, markAllRead };
}
