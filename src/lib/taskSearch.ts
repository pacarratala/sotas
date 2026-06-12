import type { Task } from "@/hooks/useTasks";

/**
 * Returns true if the task matches the search query.
 * Searches across title and description (case-insensitive).
 */
export function matchesTaskSearch(task: Task, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase().trim();
  if (!q) return true;
  if (task.title.toLowerCase().includes(q)) return true;
  if (task.description?.toLowerCase().includes(q)) return true;
  return false;
}
