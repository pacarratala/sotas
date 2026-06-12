import { supabase } from "@/integrations/supabase/client";

export interface ChecklistItem {
  id: string;
  task_id: string;
  title: string;
  is_done: boolean;
  sort_order: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

const TABLE = "task_checklist_items";

export async function fetchItems(taskId: string): Promise<ChecklistItem[]> {
  const { data, error } = await (supabase as any)
    .from(TABLE)
    .select("*")
    .eq("task_id", taskId)
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data ?? []) as ChecklistItem[];
}

export async function fetchAllForUser(): Promise<ChecklistItem[]> {
  // RLS limits to items on tasks accessible to the current user
  const { data, error } = await (supabase as any).from(TABLE).select("id, task_id, is_done");
  if (error) throw error;
  return (data ?? []) as ChecklistItem[];
}

export async function createItem(taskId: string, title: string, sortOrder: number) {
  const { data, error } = await (supabase as any)
    .from(TABLE)
    .insert({ task_id: taskId, title: title.slice(0, 200), sort_order: sortOrder })
    .select()
    .single();
  if (error) throw error;
  return data as ChecklistItem;
}

export async function updateItem(itemId: string, patch: Partial<Pick<ChecklistItem, "title" | "is_done" | "sort_order">>) {
  const clean: Record<string, unknown> = { ...patch };
  if (typeof clean.title === "string") clean.title = (clean.title as string).slice(0, 200);
  const { error } = await (supabase as any).from(TABLE).update(clean).eq("id", itemId);
  if (error) throw error;
}

export async function deleteItem(itemId: string) {
  const { error } = await (supabase as any).from(TABLE).delete().eq("id", itemId);
  if (error) throw error;
}

export async function toggleItem(item: ChecklistItem) {
  await updateItem(item.id, { is_done: !item.is_done });
}

export async function reorderItems(items: ChecklistItem[]) {
  // assign sort_order with 10/20/30 spacing
  await Promise.all(
    items.map((it, i) => updateItem(it.id, { sort_order: (i + 1) * 10 })),
  );
}

export function getProgress(items: Pick<ChecklistItem, "is_done">[]): { done: number; total: number } {
  let done = 0;
  for (const it of items) if (it.is_done) done += 1;
  return { done, total: items.length };
}

export function nextSortOrder(items: Pick<ChecklistItem, "sort_order">[]): number {
  if (items.length === 0) return 10;
  return Math.max(...items.map((i) => i.sort_order)) + 10;
}
