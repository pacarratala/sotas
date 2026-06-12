import { ReactNode } from "react";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { ExternalLink, Link2, StickyNote, Briefcase, Home, Folder } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { Task } from "@/hooks/useTasks";
import { useTaskCardContext } from "./TaskCardContext";
import { useNotes } from "@/hooks/useNotes";
import { AssigneeAvatar } from "./AssigneeAvatar";
import JiraPriorityIcon from "./JiraPriorityIcon";

const STATUS_META: Record<string, { label: string; cls: string }> = {
  todo:        { label: "To Do",       cls: "bg-[#f3f4f6] text-[#4b5563] dark:bg-slate-800/60 dark:text-slate-300" },
  on_hold:     { label: "On Hold",     cls: "bg-[#fef3c7] text-[#b45309] dark:bg-amber-900/30 dark:text-amber-300" },
  in_progress: { label: "In Progress", cls: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-200" },
  review:      { label: "Review",      cls: "bg-[#f3e8ff] text-[#7c3aed] dark:bg-violet-900/30 dark:text-violet-300" },
  done:        { label: "Done",        cls: "bg-[#d1fae5] text-[#047857] dark:bg-emerald-900/30 dark:text-emerald-300" },
};

const PRIORITY_META: Record<number, { label: string; cls: string; dot: string; count: number }> = {
  3: { label: "High",   cls: "text-[#b91c1c] dark:text-red-400",      dot: "#dc2626", count: 3 },
  2: { label: "Medium", cls: "text-[#92400e] dark:text-amber-400",    dot: "#b45309", count: 2 },
  1: { label: "Low",    cls: "text-[#4b5563] dark:text-muted-foreground", dot: "#6b7280", count: 1 },
};

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function workspaceLabel(ws: string): { label: string; icon: typeof Briefcase } {
  const w = (ws || "").toLowerCase();
  if (w === "work") return { label: "Work", icon: Briefcase };
  if (w === "personal") return { label: "Personal", icon: Home };
  return { label: ws.charAt(0).toUpperCase() + ws.slice(1), icon: Folder };
}

interface Props {
  task: Task;
  children: ReactNode;
  disabled?: boolean;
}

export function TaskHoverPreview({ task, children, disabled = false }: Props) {
  const { userId, projects, openTask } = useTaskCardContext();
  const { notes } = useNotes(userId);
  const linkedNoteCount = notes.filter((n) => n.task_id === task.id && !n.archived).length;

  if (disabled) {
    return <>{children}</>;
  }

  const project = projects.find((p) => p.id === task.project_id);
  const folder = project?.parent_id ? projects.find((p) => p.id === project.parent_id) : null;
  const projectPath = folder ? `${folder.name} / ${project!.name}` : project?.name;


  const status = STATUS_META[task.status ?? "todo"] ?? STATUS_META.todo;
  const priority = task.priority >= 1 && task.priority <= 3 ? PRIORITY_META[task.priority] : null;

  const descPreview = task.description ? stripHtml(task.description) : "";

  const ws = workspaceLabel(task.workspace);
  const WsIcon = ws.icon;

  const copyLink = () => {
    const url = `${window.location.origin}/inbox?task=${task.id}`;
    navigator.clipboard.writeText(url).then(
      () => toast.success("Link copied"),
      () => toast.error("Failed to copy link"),
    );
  };

  const openNotes = () => {
    window.dispatchEvent(new CustomEvent("sotas:open-task-notes", { detail: { taskId: task.id } }));
  };

  return (
    <HoverCard openDelay={400} closeDelay={100}>
      <HoverCardTrigger asChild>{children}</HoverCardTrigger>
      <HoverCardContent
        side="bottom"
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className="w-[360px] p-0 shadow-lg border-border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-3 pt-3 pb-2">
          <div className="flex items-start gap-2">
            {priority ? (
              <span className="mt-[2px] shrink-0">
                <JiraPriorityIcon priority={task.priority} className="inline-block" />
              </span>
            ) : null}
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => openTask(task.id)}
                className={cn(
                  "text-left text-sm font-semibold leading-snug text-foreground hover:text-primary hover:underline underline-offset-2 line-clamp-2",
                  task.completed && "line-through text-muted-foreground",
                )}
              >
                {task.title}
              </button>
            </div>
          </div>
        </div>

        {/* Meta row */}
        <div className="px-3 pb-2 flex items-center gap-2 flex-wrap">
          <AssigneeAvatar assigneeId={task.assignee_id ?? null} size="sm" />
          <span className={cn("inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium", status.cls)}>
            {status.label}
          </span>
          {priority && (
            <span className={cn("inline-flex items-center gap-1 text-[11px] font-medium", priority.cls)}>
              <span className="inline-flex items-center gap-[2px]">
                {Array.from({ length: priority.count }).map((_, i) => (
                  <span key={i} className="h-[6px] w-[6px] rounded-full" style={{ backgroundColor: priority.dot }} />
                ))}
              </span>
              {priority.label}
            </span>
          )}
        </div>

        {/* Description preview */}
        <div className="px-3 pb-3">
          {descPreview ? (
            <p className="text-xs text-foreground/80 leading-relaxed line-clamp-3">{descPreview}</p>
          ) : (
            <p className="text-xs text-muted-foreground italic">No description</p>
          )}
        </div>

        {/* Actions */}
        <div className="border-t border-border py-1">
          <button
            type="button"
            onClick={() => openTask(task.id)}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
            Open task
          </button>
          <button
            type="button"
            onClick={copyLink}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent transition-colors"
          >
            <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
            Copy link
          </button>
          {linkedNoteCount > 0 && (
            <button
              type="button"
              onClick={openNotes}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent transition-colors"
            >
              <StickyNote className="h-3.5 w-3.5 text-muted-foreground" />
              View notes ({linkedNoteCount})
            </button>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-border px-3 py-2 flex items-center gap-2 text-[11px] text-muted-foreground">
          {projectPath && (
            <>
              <Folder className="h-3 w-3" />
              <span className="truncate">{projectPath}</span>
              <span>·</span>
            </>
          )}
          <WsIcon className="h-3 w-3" />
          <span>{ws.label}</span>
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}
