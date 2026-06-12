import { useCallback, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Task } from "@/hooks/useTasks";
import { TASKS_KEY } from "@/hooks/useTasks";

/**
 * Hook that provides a deleteTask with undo toast.
 * Removes from cache immediately, schedules real delete after 5s.
 * Undo restores the cache entry and cancels the real delete.
 */
export function useUndoDelete(userId: string | null, realDelete: (id: string) => Promise<void>) {
  const qc = useQueryClient();
  const pendingRef = useRef<Map<string, { timer: ReturnType<typeof setTimeout>; task: Task }>>(new Map());

  const deleteWithUndo = useCallback(
    (task: Task) => {
      const queryKey = [TASKS_KEY, userId];

      // Optimistically remove from cache
      qc.setQueryData<Task[]>(queryKey, (old = []) => old.filter((t) => t.id !== task.id));

      // Schedule real delete
      const timer = setTimeout(() => {
        pendingRef.current.delete(task.id);
        realDelete(task.id);
      }, 5000);

      pendingRef.current.set(task.id, { timer, task });

      toast("Task deleted", {
        description: task.title.length > 50 ? task.title.slice(0, 50) + "…" : task.title,
        action: {
          label: "Undo",
          onClick: () => {
            const pending = pendingRef.current.get(task.id);
            if (pending) {
              clearTimeout(pending.timer);
              pendingRef.current.delete(task.id);
              // Restore to cache
              qc.setQueryData<Task[]>(queryKey, (old = []) => [...old, pending.task]);
              toast.success("Task restored");
            }
          },
        },
        duration: 5000,
      });
    },
    [userId, realDelete, qc]
  );

  return deleteWithUndo;
}
