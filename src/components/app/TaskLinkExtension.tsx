import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";

/* ── React component for rendering the link chip ── */

function TaskLinkView({ node }: { node: any }) {
  const taskId = node.attrs.taskId as string;
  const taskTitle = node.attrs.taskTitle as string;

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    window.dispatchEvent(
      new CustomEvent("open-task-link", { detail: { taskId } })
    );
  };

  return (
    <NodeViewWrapper as="span" className="task-link-inline">
      <span
        onClick={handleClick}
        className="task-link-chip"
        title={`Go to: ${taskTitle}`}
      >
        {taskTitle}
      </span>
    </NodeViewWrapper>
  );
}

/* ── Tiptap Node Extension ── */

export interface TaskSuggestion {
  id: string;
  title: string;
}

export const TaskLink = Node.create({
  name: "taskLink",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      taskId: { default: null },
      taskTitle: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-task-link]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, { "data-task-link": "", class: "task-link-chip" }),
      HTMLAttributes.taskTitle || "",
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TaskLinkView);
  },
});
