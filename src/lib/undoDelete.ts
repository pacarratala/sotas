import { toast } from "sonner";
import type { Task } from "@/hooks/useTasks";

/**
 * Shows a toast with undo for task deletion.
 * Calls `softDelete` immediately (optimistic), then `hardDelete` after timeout.
 * If user clicks Undo, calls `restore`.
 */
export function deleteWithUndo({
  task,
  softDelete,
  hardDelete,
  restore,
  timeout = 5000,
}: {
  task: Task;
  softDelete: () => void;
  hardDelete: () => void;
  restore: () => void;
  timeout?: number;
}) {
  softDelete();

  let committed = false;
  const timer = setTimeout(() => {
    committed = true;
    hardDelete();
  }, timeout);

  toast("Task deleted", {
    description: task.title.length > 40 ? task.title.slice(0, 40) + "…" : task.title,
    action: {
      label: "Undo",
      onClick: () => {
        if (!committed) {
          clearTimeout(timer);
          restore();
          toast.success("Task restored");
        }
      },
    },
    duration: timeout,
  });
}
