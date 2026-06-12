import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

interface OpenOpts {
  isNew?: boolean;
}

interface TaskDetailContextValue {
  openTaskId: string | null;
  anchorRect: DOMRect | null;
  isNew: boolean;
  openTask: (id: string, rect?: DOMRect | null, opts?: OpenOpts) => void;
  closeTask: () => void;
  /** Flip the currently-open task from "new" to "existing" (e.g. after Create succeeds). */
  markCreated: () => void;
}

const TaskDetailContext = createContext<TaskDetailContextValue | null>(null);

export function TaskDetailProvider({ children }: { children: ReactNode }) {
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const [isNew, setIsNew] = useState(false);

  const openTask = useCallback((id: string, rect?: DOMRect | null, opts?: OpenOpts) => {
    setOpenTaskId(id);
    setAnchorRect(rect ?? null);
    setIsNew(!!opts?.isNew);
  }, []);

  const closeTask = useCallback(() => {
    setOpenTaskId(null);
    setAnchorRect(null);
    setIsNew(false);
  }, []);

  const markCreated = useCallback(() => setIsNew(false), []);

  return (
    <TaskDetailContext.Provider value={{ openTaskId, anchorRect, isNew, openTask, closeTask, markCreated }}>
      {children}
    </TaskDetailContext.Provider>
  );
}

export function useTaskDetail() {
  const ctx = useContext(TaskDetailContext);
  if (!ctx) throw new Error("useTaskDetail must be used within TaskDetailProvider");
  return ctx;
}
