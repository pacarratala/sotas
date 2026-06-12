import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/hooks/useWorkspace";

export interface Note {
  id: string;
  user_id: string;
  title: string;
  content: string | null;
  pinned: boolean;
  archived: boolean;
  archived_at: string | null;
  project_id: string | null;
  task_id: string | null;
  workspace: string;
  team_id: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}


export function useNotes(userId: string | null) {
  const [allNotes, setAllNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const { activeTeamId, workspace: activeWorkspace } = useWorkspace();

  const fetchNotes = useCallback(async () => {
    if (!userId) { setAllNotes([]); setLoading(false); return; }
    const { data, error } = await supabase
      .from("notes")
      .select("*")
      .order("pinned", { ascending: false })
      .order("updated_at", { ascending: false });
    if (!error && data) setAllNotes(data as Note[]);
    setLoading(false);
  }, [userId]);

  useEffect(() => { fetchNotes(); }, [fetchNotes]);

  // Scope notes to active workspace (team + optional custom workspace id)
  const notes = useMemo(
    () => {
      const isCustom = typeof activeWorkspace === "string" && activeWorkspace.startsWith("ws_");
      return allNotes.filter((n) => {
        const teamMatch = activeTeamId === null ? !n.team_id : n.team_id === activeTeamId;
        if (!teamMatch) return false;
        if (isCustom) return n.workspace === activeWorkspace;
        return true;
      });
    },
    [allNotes, activeTeamId, activeWorkspace],
  );

  const createNote = useCallback(
    async (
      title: string,
      content?: string,
      workspace?: string,
      opts?: { taskId?: string | null }
    ): Promise<string | null> => {
      if (!userId) return null;
      const isCustom = typeof activeWorkspace === "string" && activeWorkspace.startsWith("ws_");
      const wsToUse = workspace ?? (isCustom ? activeWorkspace : (activeTeamId ? "work" : "personal"));
      const { data, error } = await supabase
        .from("notes")
        .insert({
          user_id: userId,
          title,
          content: content ?? null,
          workspace: wsToUse,
          team_id: activeTeamId,
          task_id: opts?.taskId ?? null,
        })
        .select("*")
        .single();
      if (error || !data) return null;
      setAllNotes((prev) => [data as Note, ...prev]);
      return (data as Note).id;
    },
    [userId, activeTeamId, activeWorkspace]
  );

  const updateNote = useCallback(
    async (id: string, patch: Partial<Pick<Note, "title" | "content" | "pinned" | "position" | "archived" | "archived_at" | "project_id" | "workspace" | "task_id">>) => {
      const { error } = await supabase.from("notes").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
      setAllNotes((prev) =>
        prev.map((n) => (n.id === id ? { ...n, ...patch, updated_at: new Date().toISOString() } : n))
      );
    },
    []
  );



  const archiveNote = useCallback(
    async (id: string) => {
      await updateNote(id, { archived: true, archived_at: new Date().toISOString(), pinned: false });
    },
    [updateNote]
  );

  const unarchiveNote = useCallback(
    async (id: string) => {
      await updateNote(id, { archived: false, archived_at: null });
    },
    [updateNote]
  );

  const deleteNote = useCallback(
    async (id: string) => {
      await supabase.from("notes").delete().eq("id", id);
      setAllNotes((prev) => prev.filter((n) => n.id !== id));
    },
    []
  );

  return { notes, loading, createNote, updateNote, archiveNote, unarchiveNote, deleteNote, refetch: fetchNotes };
}

