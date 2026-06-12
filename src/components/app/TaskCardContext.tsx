import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useProjects, type Project } from "@/hooks/useProjects";
import { useCategories, type Category } from "@/hooks/useCategories";
import { useTasks } from "@/hooks/useTasks";
import { useTimerStable } from "@/hooks/useTimer";
import { useTaskDetail } from "@/hooks/useTaskDetail";
import { useTaskVoiceNoteCounts, type VoiceNoteCounts } from "@/hooks/useTaskVoiceNoteCounts";

interface TaskCardContextValue {
  userId: string | null;
  projects: Project[];
  categories: Category[];
  updateTask: ReturnType<typeof useTasks>["updateTask"];
  scheduleTask: ReturnType<typeof useTasks>["scheduleTask"];
  snoozeTask: ReturnType<typeof useTasks>["snoozeTask"];
  archiveTask: ReturnType<typeof useTasks>["archiveTask"];
  unarchiveTask: ReturnType<typeof useTasks>["unarchiveTask"];
  openTask: ReturnType<typeof useTaskDetail>["openTask"];
  timerTotals: Map<string, number>;
  runningTaskId: string | null;
  voiceNoteCounts: Map<string, VoiceNoteCounts>;
}

const noop = (() => {}) as any;
const FALLBACK: TaskCardContextValue = {
  userId: null,
  projects: [],
  categories: [],
  updateTask: noop,
  scheduleTask: noop,
  snoozeTask: noop,
  archiveTask: noop,
  unarchiveTask: noop,
  openTask: noop,
  timerTotals: new Map(),
  runningTaskId: null,
  voiceNoteCounts: new Map(),
};

const TaskCardCtx = createContext<TaskCardContextValue>(FALLBACK);

export function useTaskCardContext() {
  return useContext(TaskCardCtx);
}

/**
 * Provides shared data that every TaskCard needs.
 * Mount once near the top of the layout (e.g. inside AppLayout)
 * so that N task cards share ONE subscription instead of N × 5.
 */
export function TaskCardProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const { projects } = useProjects(uid);
  const { categories } = useCategories(uid);
  const { updateTask, scheduleTask, snoozeTask, archiveTask, unarchiveTask } = useTasks(uid);
  const { openTask } = useTaskDetail();
  const { totals: timerTotals, activeTaskId: runningTaskId } = useTimerStable();
  const voiceNoteCounts = useTaskVoiceNoteCounts(uid);

  const value = useMemo<TaskCardContextValue>(
    () => ({
      userId: uid,
      projects,
      categories,
      updateTask,
      scheduleTask,
      snoozeTask,
      archiveTask,
      unarchiveTask,
      openTask,
      timerTotals,
      runningTaskId,
      voiceNoteCounts,
    }),
    [uid, projects, categories, updateTask, scheduleTask, snoozeTask, archiveTask, unarchiveTask, openTask, timerTotals, runningTaskId, voiceNoteCounts],
  );

  return <TaskCardCtx.Provider value={value}>{children}</TaskCardCtx.Provider>;
}
