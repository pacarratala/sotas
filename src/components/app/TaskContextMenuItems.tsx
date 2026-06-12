import { useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import type { Task } from "@/hooks/useTasks";
import {
  Pencil, Trash2, Hash, Folder, Check, Briefcase, Home,
  FolderKanban, Coffee, ArrowRight, Sun, Archive, Undo2, Activity,
  StickyNote,
} from "lucide-react";

import StatusIcon from "./StatusIcon";
import type { TaskStatus } from "@/hooks/useTasks";

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: "todo", label: "To Do" },
  { value: "on_hold", label: "On Hold" },
  { value: "in_progress", label: "In Progress" },
  { value: "review", label: "Review" },
  { value: "done", label: "Done" },
];
import { format, addDays, nextMonday } from "date-fns";
import { toast } from "sonner";
import {
  ContextMenuItem, ContextMenuSeparator, ContextMenuLabel,
  ContextMenuSub, ContextMenuSubTrigger, ContextMenuSubContent,
} from "@/components/ui/context-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useTaskCardContext } from "./TaskCardContext";

/**
 * Shared context-menu items rendered identically in TaskCard (list) and KanbanTaskCard.
 * Expects to be placed inside a <ContextMenuContent>.
 */
export function TaskContextMenuItems({
  task,
  onRename,
  onDelete,
  onChangeWorkspace,
  onOpenNotes,
  linkedNoteCount = 0,
}: {
  task: Task;
  onRename?: () => void;
  onDelete?: () => void;
  onChangeWorkspace?: (workspace: string) => void;
  onOpenNotes?: () => void;
  linkedNoteCount?: number;
}) {

  const {
    projects,
    updateTask,
    snoozeTask,
    archiveTask,
    unarchiveTask,
  } = useTaskCardContext();

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const today = new Date();

  const titlePreview = task.title.length > 40 ? task.title.slice(0, 40) + "…" : task.title;

  const handleSnooze = useCallback((date: string, label: string) => {
    snoozeTask(task.id, date);
    toast.success(`Snoozed until ${label}`, { description: titlePreview });
  }, [task.id, snoozeTask, titlePreview]);

  const handleClearSnooze = useCallback(() => {
    updateTask(task.id, { snoozed_until: null });
    toast.success("Snooze cleared", { description: titlePreview });
  }, [task.id, updateTask, titlePreview]);

  const handleWorkspace = useCallback((ws: string) => {
    if (onChangeWorkspace) onChangeWorkspace(ws);
    else updateTask(task.id, { workspace: ws });
    toast.success(`Moved to ${ws === "work" ? "Work" : "Personal"}`, { description: titlePreview });
  }, [task.id, updateTask, onChangeWorkspace, titlePreview]);

  const handleMoveToProject = useCallback((projectId: string | null, projectName: string) => {
    updateTask(task.id, { project_id: projectId });
    toast.success(projectId ? `Moved to ${projectName}` : "Removed from project", { description: titlePreview });
  }, [task.id, updateTask, titlePreview]);

  const handleChangeStatus = useCallback((status: TaskStatus, label: string) => {
    const patch: Partial<Task> = { status };
    if (status === "done") {
      patch.completed = true;
      patch.completed_at = new Date().toISOString();
    } else if (task.completed) {
      patch.completed = false;
      patch.completed_at = null;
    }
    updateTask(task.id, patch);
    toast.success(`Status: ${label}`, { description: titlePreview });
  }, [task.id, task.completed, updateTask, titlePreview]);

  const handleArchive = useCallback(() => {
    if (task.archived) {
      unarchiveTask(task.id);
      toast.success("Restored from archive", { description: titlePreview });
    } else {
      archiveTask(task.id);
      toast.success("Archived", {
        description: titlePreview,
        action: {
          label: "Undo",
          onClick: () => unarchiveTask(task.id),
        },
      });
    }
  }, [task.id, task.archived, archiveTask, unarchiveTask, titlePreview]);

  const handleDelete = useCallback(() => {
    onDelete?.();
    setShowDeleteConfirm(false);
    // Toast with undo is handled by useUndoDelete in the parent page
  }, [onDelete]);

  return (
    <>
      {/* Rename */}
      {onRename && (
        <ContextMenuItem onSelect={() => {
          onRename();
          // Toast shown after commit, not on menu click
        }}>
          <Pencil className="mr-2 h-4 w-4" />
          Rename
        </ContextMenuItem>
      )}

      <ContextMenuSeparator />

      {/* Snooze */}
      <ContextMenuLabel className="text-xs">Snooze until</ContextMenuLabel>
      <ContextMenuItem onSelect={() => {
        const date = format(addDays(today, 1), "yyyy-MM-dd");
        handleSnooze(date, "tomorrow");
      }}>
        <Coffee className="mr-2 h-4 w-4" />
        Tomorrow
        <span className="ml-auto text-xs text-muted-foreground">{format(addDays(today, 1), "EEE")}</span>
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => {
        const date = format(nextMonday(today), "yyyy-MM-dd");
        handleSnooze(date, "next week");
      }}>
        <ArrowRight className="mr-2 h-4 w-4" />
        Next week
        <span className="ml-auto text-xs text-muted-foreground">{format(nextMonday(today), "EEE d")}</span>
      </ContextMenuItem>
      {task.snoozed_until && (
        <ContextMenuItem onSelect={handleClearSnooze}>
          <Sun className="mr-2 h-4 w-4" />
          Clear snooze
        </ContextMenuItem>
      )}

      <ContextMenuSeparator />

      {/* Change status */}
      <ContextMenuSub>
        <ContextMenuSubTrigger>
          <Activity className="mr-2 h-4 w-4" />
          Change status
        </ContextMenuSubTrigger>
        <ContextMenuSubContent>
          {STATUS_OPTIONS.map((opt) => (
            <ContextMenuItem
              key={opt.value}
              onSelect={() => handleChangeStatus(opt.value, opt.label)}
              className={cn(task.status === opt.value && "font-semibold")}
            >
              <span className="mr-2 inline-flex h-3.5 w-3.5 items-center justify-center">
                <StatusIcon status={opt.value} />
              </span>
              {opt.label}
              {task.status === opt.value && <Check className="ml-auto h-3.5 w-3.5" />}
            </ContextMenuItem>
          ))}
        </ContextMenuSubContent>
      </ContextMenuSub>

      <ContextMenuSeparator />

      {/* Add note / Notes (X) — quick capture without opening the full drawer */}
      {onOpenNotes && (
        <ContextMenuItem
          onSelect={(e) => {
            e.preventDefault();
            // Defer so the context menu can close before the popover opens —
            // otherwise the menu's outside-click handler immediately dismisses it.
            setTimeout(() => onOpenNotes(), 0);
          }}
        >
          <StickyNote className="mr-2 h-4 w-4" />
          {linkedNoteCount > 0 ? `Notes (${linkedNoteCount})` : "Add note"}
        </ContextMenuItem>
      )}

      <ContextMenuSeparator />



      {/* Move to... — opens the unified picker */}
      <ContextMenuItem
        onSelect={() => {
          window.dispatchEvent(
            new CustomEvent("sotas:open-move-picker", { detail: { taskIds: [task.id] } }),
          );
        }}
      >
        <FolderKanban className="mr-2 h-4 w-4" />
        Move to...
      </ContextMenuItem>


      <ContextMenuSeparator />

      {/* Archive */}
      <ContextMenuItem onSelect={handleArchive}>
        <Archive className="mr-2 h-4 w-4" />
        {task.archived ? "Restore from archive" : "Archive"}
      </ContextMenuItem>

      {/* Delete — opens confirmation */}
      {onDelete && (
        <ContextMenuItem
          onSelect={(e) => {
            e.preventDefault();
            setShowDeleteConfirm(true);
          }}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </ContextMenuItem>
      )}

      {/* Delete confirmation dialog */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete task</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{task.title}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
