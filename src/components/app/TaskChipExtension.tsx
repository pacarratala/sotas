import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { TASKS_KEY, type Task } from "@/hooks/useTasks";
import { format } from "date-fns";

/**
 * Inline atom node representing a task chip embedded in a note.
 * Stores only `taskId`; live data (title / status / due date / completed)
 * is resolved from the global tasks cache (with a fallback fetch).
 */

const STATUS_LABEL: Record<string, string> = {
  todo: "To do",
  in_progress: "In progress",
  on_hold: "On hold",
  review: "Review",
  done: "Done",
};

const STATUS_CLASS: Record<string, string> = {
  todo: "task-chip-status-todo",
  in_progress: "task-chip-status-progress",
  on_hold: "task-chip-status-hold",
  review: "task-chip-status-review",
  done: "task-chip-status-done",
};

function TaskChipView({ node }: { node: any }) {
  const taskId = node.attrs.taskId as string;
  const fallbackTitle = (node.attrs.taskTitle as string) || "";
  const { user } = useAuth();
  const qc = useQueryClient();

  // Try the global tasks cache first (kept fresh by useTasks realtime).
  const cached = (qc.getQueryData<Task[]>([TASKS_KEY, user?.id]) ?? []).find(
    (t) => t.id === taskId,
  );

  const { data: fetched } = useQuery({
    queryKey: ["task-chip", taskId],
    enabled: !cached && !!taskId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tasks")
        .select("id,title,status,completed,scheduled_date")
        .eq("id", taskId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const task = cached ?? fetched ?? null;
  const missing = !task && fetched === null;

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (missing) return;
    window.dispatchEvent(
      new CustomEvent("open-task-link", { detail: { taskId } }),
    );
  };

  if (missing) {
    return (
      <NodeViewWrapper as="span" className="task-chip-inline">
        <span className="task-chip task-chip-missing" title="This task was deleted">
          (deleted task)
        </span>
      </NodeViewWrapper>
    );
  }

  const title = task?.title ?? fallbackTitle ?? "Task";
  const status = (task?.status as string) ?? "todo";
  const completed = !!task?.completed;
  const due = task?.scheduled_date ?? null;

  return (
    <NodeViewWrapper as="span" className="task-chip-inline">
      <span
        onClick={handleClick}
        className={`task-chip ${completed ? "task-chip-completed" : ""}`}
        role="button"
        tabIndex={0}
        title={`Open task: ${title}`}
        contentEditable={false}
      >
        <span className={`task-chip-status ${STATUS_CLASS[status] ?? ""}`}>
          {STATUS_LABEL[status] ?? status}
        </span>
        <span className="task-chip-title">{title}</span>
        {due && (
          <span className="task-chip-due">
            {format(new Date(due + "T00:00:00"), "MMM d")}
          </span>
        )}
      </span>
    </NodeViewWrapper>
  );
}

export const TaskChip = Node.create({
  name: "taskChip",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      taskId: { default: null },
      taskTitle: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-task-chip]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-task-chip": "",
        "data-task-id": HTMLAttributes.taskId ?? "",
        class: "task-chip",
      }),
      HTMLAttributes.taskTitle || "",
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TaskChipView);
  },
});
