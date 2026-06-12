import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export type RoadmapStatus = "planned" | "in_progress" | "shipped";
export type RoadmapItem = {
  id: string;
  title: string;
  description: string;
  status: RoadmapStatus;
  category: string;
  sort_order: number;
  vote_count: number;
  user_voted: boolean;
};

export function useRoadmap() {
  const { user } = useAuth();
  const [items, setItems] = useState<RoadmapItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [{ data: rows }, { data: votes }, { data: myVotes }] = await Promise.all([
      supabase.from("roadmap_items").select("*").order("sort_order"),
      supabase.rpc("get_roadmap_vote_counts"),
      user
        ? supabase.from("roadmap_votes").select("item_id").eq("user_id", user.id)
        : Promise.resolve({ data: [] as { item_id: string }[] }),
    ]);

    const counts = new Map<string, number>();
    (votes ?? []).forEach((v: any) => counts.set(v.item_id, Number(v.vote_count) || 0));
    const mine = new Set((myVotes ?? []).map((v: any) => v.item_id));

    setItems(
      (rows ?? []).map((r: any) => ({
        ...r,
        vote_count: counts.get(r.id) ?? 0,
        user_voted: mine.has(r.id),
      })),
    );
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const toggleVote = async (item: RoadmapItem) => {
    if (!user) return { needsAuth: true } as const;
    // Optimistic
    setItems((cur) =>
      cur.map((i) =>
        i.id === item.id
          ? {
              ...i,
              user_voted: !i.user_voted,
              vote_count: i.vote_count + (i.user_voted ? -1 : 1),
            }
          : i,
      ),
    );
    if (item.user_voted) {
      await supabase.from("roadmap_votes").delete().eq("item_id", item.id).eq("user_id", user.id);
    } else {
      await supabase.from("roadmap_votes").insert({ item_id: item.id, user_id: user.id });
    }
    return { needsAuth: false } as const;
  };

  const submitSuggestion = async (title: string, description: string) => {
    if (!user) return { needsAuth: true } as const;
    const { error } = await supabase
      .from("roadmap_suggestions")
      .insert({ title, description, user_id: user.id });
    return { needsAuth: false, error } as const;
  };

  const grouped = useMemo(() => {
    const g: Record<RoadmapStatus, RoadmapItem[]> = { planned: [], in_progress: [], shipped: [] };
    [...items]
      .sort((a, b) => b.vote_count - a.vote_count || a.sort_order - b.sort_order)
      .forEach((i) => g[i.status].push(i));
    return g;
  }, [items]);

  return { items, grouped, loading, toggleVote, submitSuggestion, refresh: load };
}
