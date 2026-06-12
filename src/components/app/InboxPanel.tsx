import { X, Inbox } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTasks } from "@/hooks/useTasks";
import { TaskCard } from "./TaskCard";

export function InboxPanel({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const { tasks, toggleComplete, deleteTask, updateTask } = useTasks(user?.id ?? null);
  const inbox = tasks.filter((t) => t.bucket === "inbox");

  return (
    <div className="w-full sm:w-[340px] h-full border-l border-border flex flex-col bg-background shrink-0">
      <div className="h-12 px-4 flex items-center justify-between border-b border-border">
        <div className="flex items-center gap-2">
          <Inbox className="h-4 w-4 text-foreground" />
          <span className="text-sm font-semibold">Inbox</span>
        </div>
        <button
          onClick={onClose}
          className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {inbox.length === 0 ? (
          <div className="text-center text-sm text-muted-foreground py-12 px-6">
            Your inbox is empty. Capture anything that crosses your mind.
          </div>
        ) : (
          inbox.map((t) => (
            <TaskCard
              key={t.id}
              task={t}
              draggable={false}
              onToggle={() => toggleComplete(t)}
              onDelete={() => deleteTask(t.id)}
              onUpdateTitle={(title) => updateTask(t.id, { title })}
            />
          ))
        )}
      </div>
    </div>
  );
}
