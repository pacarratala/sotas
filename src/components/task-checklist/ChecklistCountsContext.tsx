import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { fetchAllForUser } from "@/lib/checklist";

interface ChecklistCounts {
  // taskId -> { done, total }
  counts: Map<string, { done: number; total: number }>;
  /** True only inside views that should render the inline checklist badge on task cards. */
  showBadge: boolean;
}

const Ctx = createContext<ChecklistCounts>({ counts: new Map(), showBadge: false });

export function useChecklistCounts() {
  return useContext(Ctx);
}

/**
 * Provides a Map<taskId, {done,total}> of checklist progress, subscribed via realtime.
 * `showBadge` is gated by the nested <ChecklistBadgeGate> – only views that wrap their
 * subtree in the gate (currently the Project page) will render the badge on task cards.
 */
export function ChecklistCountsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [counts, setCounts] = useState<Map<string, { done: number; total: number }>>(new Map());

  useEffect(() => {
    if (!uid) {
      setCounts(new Map());
      return;
    }
    let active = true;
    const refresh = async () => {
      try {
        const items = await fetchAllForUser();
        if (!active) return;
        const map = new Map<string, { done: number; total: number }>();
        for (const it of items) {
          const r = map.get(it.task_id) ?? { done: 0, total: 0 };
          r.total += 1;
          if (it.is_done) r.done += 1;
          map.set(it.task_id, r);
        }
        setCounts(map);
      } catch {
        /* ignore */
      }
    };
    void refresh();
    const ch = supabase
      .channel(`tci_counts_${uid}_${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "task_checklist_items" },
        () => { void refresh(); },
      )
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(ch);
    };
  }, [uid]);

  return <Ctx.Provider value={{ counts, showBadge: false }}>{children}</Ctx.Provider>;
}

/**
 * Wrap a subtree in this gate to opt-in to rendering the small "✓ X/Y" badge on
 * TaskCard / KanbanTaskCard. Must be nested inside <ChecklistCountsProvider>.
 */
export function ChecklistBadgeGate({ children }: { children: ReactNode }) {
  const parent = useContext(Ctx);
  return (
    <Ctx.Provider value={{ counts: parent.counts, showBadge: true }}>
      {children}
    </Ctx.Provider>
  );
}
