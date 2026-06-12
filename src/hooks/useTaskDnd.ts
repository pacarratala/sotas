import { useState, useCallback } from "react";
import { MouseSensor, TouchSensor, useSensor, useSensors, type DragStartEvent, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import type { Task } from "@/hooks/useTasks";

/**
 * Shared drag-and-drop logic for task lists + calendar.
 * Returns sensors, active drag state, and handlers.
 */
export function useTaskDnd({
  tasks,
  updateTask,
  defaultBucket,
  defaultDate,
}: {
  tasks: Task[];
  updateTask: (id: string, patch: Partial<Task>) => Promise<{ error: Error | null }>;
  defaultBucket?: string;
  defaultDate?: string;
}) {
  const sensors = useSensors(
    // Mouse-only on desktop; touch goes through TouchSensor with a press-and-hold delay
    // so a quick vertical swipe on mobile scrolls the list instead of starting a drag.
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
  );
  const [activeTask, setActiveTask] = useState<Task | null>(null);

  const onDragStart = useCallback(
    (e: DragStartEvent) => {
      const t = tasks.find((t) => t.id === String(e.active.id)) ?? null;
      setActiveTask(t);
    },
    [tasks]
  );

  const onDragEnd = useCallback(
    (e: DragEndEvent) => {
      setActiveTask(null);
      const { active, over } = e;
      if (!over) return;

      const activeId = String(active.id);
      const overId = String(over.id);

      // Dropped on a calendar slot
      if (overId.startsWith("slot:")) {
        const [, dateStr, hourStr, minStr] = overId.split(":");
        const time = `${hourStr.padStart(2, "0")}:${minStr.padStart(2, "0")}:00`;
        updateTask(activeId, {
          bucket: (defaultBucket ?? "today") as Task["bucket"],
          scheduled_date: dateStr,
          scheduled_time: time,
        });
        return;
      }

      // Dropped on the unscheduled list
      if (overId === "task-list-drop") {
        updateTask(activeId, {
          bucket: (defaultBucket ?? "today") as Task["bucket"],
          scheduled_date: defaultDate ?? null,
          scheduled_time: null,
        });
        return;
      }

      // Dropped on a status section header
      if (overId.startsWith("status-") && overId.endsWith("-drop")) {
        const status = overId.slice("status-".length, -"-drop".length) as Task["status"];
        updateTask(activeId, { status });
        return;
      }

      // Reorder within the list: over.id is another task's id
      if (activeId !== overId && tasks.some((t) => t.id === overId)) {
        const oldIndex = tasks.findIndex((t) => t.id === activeId);
        const newIndex = tasks.findIndex((t) => t.id === overId);
        if (oldIndex === -1 || newIndex === -1) return;

        const reordered = arrayMove(tasks, oldIndex, newIndex);
        // Persist new positions
        reordered.forEach((t, i) => {
          if (t.position !== i) {
            updateTask(t.id, { position: i });
          }
        });
      }
    },
    [tasks, updateTask, defaultBucket, defaultDate]
  );

  const onDragCancel = useCallback(() => setActiveTask(null), []);

  return { sensors, activeTask, onDragStart, onDragEnd, onDragCancel };
}
