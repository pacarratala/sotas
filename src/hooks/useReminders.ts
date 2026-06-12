import { useEffect, useRef, useCallback } from "react";
import { toast } from "sonner";
import type { Task } from "./useTasks";

const POLL_INTERVAL = 30_000; // 30 seconds

/**
 * Polls tasks for due reminders and fires toast notifications.
 * Dismisses a reminder after firing (sets reminder_at = null).
 */
export function useReminders(
  tasks: Task[],
  updateTask: (id: string, patch: Partial<Task>) => Promise<{ error: Error | null }>
) {
  const firedRef = useRef<Set<string>>(new Set());

  const check = useCallback(() => {
    const now = Date.now();
    for (const task of tasks) {
      if (!task.reminder_at || task.completed || task.archived) continue;
      if (firedRef.current.has(task.id)) continue;
      const reminderTime = new Date(task.reminder_at).getTime();
      if (reminderTime <= now) {
        firedRef.current.add(task.id);
        toast("⏰ Reminder", {
          description: task.title,
          duration: 8000,
          action: {
            label: "Dismiss",
            onClick: () => {},
          },
        });
        // Clear the reminder so it doesn't fire again
        updateTask(task.id, { reminder_at: null });
      }
    }
  }, [tasks, updateTask]);

  useEffect(() => {
    check();
    const interval = setInterval(check, POLL_INTERVAL);
    return () => clearInterval(interval);
  }, [check]);

  // Clean up fired set when tasks change (e.g., task deleted)
  useEffect(() => {
    const taskIds = new Set(tasks.map((t) => t.id));
    for (const id of firedRef.current) {
      if (!taskIds.has(id)) firedRef.current.delete(id);
    }
  }, [tasks]);
}
