import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface VoiceNoteCounts {
  total: number;
  unread: number;
}

/**
 * Returns a Map<taskId, { total, unread }> of voice notes for every task owned by `userId`.
 * Single subscription shared across the app via TaskCardContext, so Today / This week /
 * Next week / Kanban all see the same unread badge in real time.
 */
export function useTaskVoiceNoteCounts(userId: string | null) {
  const [counts, setCounts] = useState<Map<string, VoiceNoteCounts>>(new Map());

  useEffect(() => {
    if (!userId) {
      setCounts(new Map());
      return;
    }
    let active = true;

    const refresh = async () => {
      const { data, error } = await supabase
        .from("voice_notes")
        .select("task_id, read_at")
        .eq("user_id", userId);
      if (error || !active || !data) return;
      const map = new Map<string, VoiceNoteCounts>();
      for (const row of data as { task_id: string; read_at: string | null }[]) {
        const cur = map.get(row.task_id) ?? { total: 0, unread: 0 };
        cur.total += 1;
        if (!row.read_at) cur.unread += 1;
        map.set(row.task_id, cur);
      }
      setCounts(map);
    };

    refresh();

    const channel = supabase
      .channel(`voice_notes_counts_${userId}_${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "voice_notes", filter: `user_id=eq.${userId}` },
        () => { void refresh(); }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [userId]);

  return counts;
}
