import { useMemo } from "react";
import { UserCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTasks, type Task, type TaskStatus } from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { useCategories } from "@/hooks/useCategories";
import { useProfile } from "@/hooks/useProfile";
import { useCurrentUserDisplay } from "@/hooks/useCurrentUserDisplay";
import { useTaskDetail } from "@/hooks/useTaskDetail";
import { useUndoDelete } from "@/hooks/useUndoDelete";
import { KanbanBoard } from "@/components/app/KanbanBoard";
import { Skeleton } from "@/components/ui/skeleton";

export default function AssignedToMe() {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const { tasks, loading, updateTask, toggleComplete, deleteTask } = useTasks(uid);
  const { projects } = useProjects(uid);
  const { categories } = useCategories(uid);
  const { avatarSeed: profileSeed } = useProfile(uid ?? undefined);
  const { displayName: currentUserName } = useCurrentUserDisplay();
  const { openTask } = useTaskDetail();
  const deleteWithUndo = useUndoDelete(uid, async (id) => {
    await deleteTask(id);
  });

  const mine = useMemo(() => {
    if (!uid) return [] as Task[];
    return tasks.filter(
      (t) => t.assignee_id === uid && !t.archived && t.user_id !== uid,
    );
  }, [tasks, uid]);

  const handleStatusChange = (
    taskId: string,
    status: TaskStatus,
    autoComplete: boolean,
  ) => {
    if (autoComplete) {
      updateTask(taskId, {
        status,
        completed: true,
        completed_at: new Date().toISOString(),
      });
      return;
    }
    const task = tasks.find((t) => t.id === taskId);
    if (task?.status === "done" && status !== "done") {
      updateTask(taskId, { status, completed: false, completed_at: null });
    } else {
      updateTask(taskId, { status });
    }
  };

  return (
    <div className="flex flex-col h-full">
      <header className="flex items-center gap-3 px-4 sm:px-6 lg:px-10 pt-6 pb-4 shrink-0">
        <div className="h-10 w-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
          <UserCheck className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl font-semibold">Assigned to me</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Tasks teammates have assigned to you across all teams.
          </p>
        </div>
      </header>

      {loading ? (
        <div className="px-4 sm:px-6 lg:px-10 space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-md" />
          ))}
        </div>
      ) : (
        <div className="flex-1 overflow-hidden bg-muted/10 px-2 sm:px-4 lg:px-6 pb-4">
          <KanbanBoard
            tasks={mine}
            projects={projects}
            categories={categories}
            userDisplayName={currentUserName}
            userSeed={profileSeed ?? user?.email ?? "user"}
            onStatusChange={handleStatusChange}
            onCardClick={(taskId) => openTask(taskId, new DOMRect())}
            onToggleComplete={(taskId) => {
              const t = tasks.find((x) => x.id === taskId);
              if (t) toggleComplete(t);
            }}
            onSchedule={(taskId, date) => {
              if (date) updateTask(taskId, { scheduled_date: date });
              else updateTask(taskId, { scheduled_date: null });
            }}
            onSetPriority={(taskId, priority) => updateTask(taskId, { priority })}
            onUpdateTitle={(taskId, title) => updateTask(taskId, { title })}
            onDelete={(taskId) => {
              const t = tasks.find((x) => x.id === taskId);
              if (t) deleteWithUndo(t);
              else deleteTask(taskId);
            }}
          />
        </div>
      )}
    </div>
  );
}
