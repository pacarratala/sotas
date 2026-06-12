import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";

// ---- Minimal stubs ----
vi.mock("@dnd-kit/sortable", () => ({
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: vi.fn(),
    transform: null,
    transition: undefined,
    isDragging: false,
  }),
}));

vi.mock("@dnd-kit/utilities", () => ({
  CSS: { Transform: { toString: () => undefined } },
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1" } }),
}));

vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({ projects: [] }),
  PROJECT_COLORS: [],
}));

vi.mock("@/hooks/useTasks", async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  return {
    ...original,
    useTasks: () => ({
      tasks: [],
      loading: false,
      updateTask: vi.fn(),
      scheduleTask: vi.fn(),
      snoozeTask: vi.fn(),
      archiveTask: vi.fn(),
      unarchiveTask: vi.fn(),
    }),
  };
});

vi.mock("@/hooks/useTaskDetail", () => ({
  useTaskDetail: () => ({ openTask: vi.fn() }),
}));

vi.mock("@/hooks/useTimer", () => ({
  useTimer: () => ({ totals: new Map(), activeTaskId: null, elapsed: 0 }),
  useTimerStable: () => ({ totals: new Map(), activeTaskId: null }),
  formatDurationShort: (s: number) => `${s}s`,
}));

vi.mock("@/hooks/useCategories", () => ({
  useCategories: () => ({ categories: [] }),
}));

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ avatarSize: "sm" }),
  AVATAR_SIZE_PX: { sm: { kanban: 20 }, md: { kanban: 24 }, lg: { kanban: 28 } },
}));

import { TaskCard } from "../TaskCard";
import { KanbanTaskCard } from "../KanbanTaskCard";
import type { Task } from "@/hooks/useTasks";

const baseTask: Task = {
  id: "t1",
  title: "Test task",
  completed: false,
  completed_at: null,
  archived: false,
  archived_at: null,
  bucket: "inbox",
  priority: 2,
  scheduled_date: "2026-05-10",
  scheduled_time: "09:00:00",
  duration_minutes: 30,
  project_id: null,
  category_id: null,
  position: 0,
  description: null,
  snoozed_until: null,
  user_id: "u1",
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  recurrence: null,
  status: "todo",
  ticket_label: null,
  workspace: "personal",
  reminder_at: null,
};

const noop = vi.fn();

function renderKanban(props: Partial<Parameters<typeof KanbanTaskCard>[0]> = {}) {
  return render(
    <TooltipProvider>
      <KanbanTaskCard
        task={baseTask}
        {...props}
      />
    </TooltipProvider>
  );
}

describe("TaskCard — title alignment with checkbox", () => {
  it("checkbox is a shrink-0 element with mt-[3px] for baseline alignment", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} />
    );
    const checkbox = container.querySelector("button[aria-label='Complete']")!;
    expect(checkbox).toBeTruthy();
    expect(checkbox.className).toContain("shrink-0");
    expect(checkbox.className).toContain("mt-[3px]");
  });

  it("content area uses flex-1 min-w-0 for proper truncation", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} />
    );
    const card = container.querySelector(".akiflow-task-card")!;
    const contentDiv = card.querySelector(".flex-1.min-w-0");
    expect(contentDiv).toBeTruthy();
  });

  it("date/time metadata is in a separate second row, not inline with title", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} />
    );
    const card = container.querySelector(".akiflow-task-card")!;
    const contentDiv = card.querySelector(".flex-1.min-w-0")!;
    // The title is inside the first child div (the clickable area)
    const titleArea = contentDiv.children[0] as HTMLElement;
    expect(titleArea).toBeTruthy();
    // The second row is the metadata row
    const metadataRow = contentDiv.children[1] as HTMLElement;
    expect(metadataRow).toBeTruthy();
    expect(metadataRow.className).toContain("mt-0.5");
    expect(metadataRow.className).toContain("flex");
  });

  it("scheduled_time renders in the second row, not the title row", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} />
    );
    const card = container.querySelector(".akiflow-task-card")!;
    const contentDiv = card.querySelector(".flex-1.min-w-0")!;
    // Title row (first child)
    const titleClickArea = contentDiv.children[0] as HTMLElement;
    expect(titleClickArea.textContent).not.toContain("09:00");
    // Second row should contain the time
    const secondRow = contentDiv.children[1] as HTMLElement;
    expect(secondRow.textContent).toContain("09:00");
    expect(secondRow.textContent).toContain("30m");
  });

  it("priority dots render inline with the title, not in the second row", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} />
    );
    const card = container.querySelector(".akiflow-task-card")!;
    const contentDiv = card.querySelector(".flex-1.min-w-0")!;
    const titleClickArea = contentDiv.children[0] as HTMLElement;
    // Priority icon dots are in the title row
    const priorityDots = titleClickArea.querySelectorAll(".rounded-full");
    expect(priorityDots.length).toBeGreaterThan(0);
  });

  it("compact mode hides the second metadata row", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} compact />
    );
    const card = container.querySelector(".akiflow-task-card")!;
    const contentDiv = card.querySelector(".flex-1.min-w-0")!;
    // In compact mode, only title row should exist (no metadata row)
    expect(contentDiv.children.length).toBe(1);
  });

  it("very long title truncates without breaking layout", () => {
    const longTask = {
      ...baseTask,
      title: "This is a very long task title that should truncate properly without breaking the layout of the card",
    };
    const { container } = render(
      <TaskCard task={longTask} onToggle={noop} onDelete={noop} />
    );
    const truncatedSpan = container.querySelector(".truncate");
    expect(truncatedSpan).toBeTruthy();
    expect(truncatedSpan!.textContent).toBe(longTask.title);
  });
});

describe("KanbanTaskCard — layout structure", () => {
  it("checkbox aligns with title via items-start flex", () => {
    const { container } = renderKanban({ onToggleComplete: noop });
    const bodyFlex = container.querySelector(".flex.items-start.gap-2");
    expect(bodyFlex).toBeTruthy();
    const checkbox = bodyFlex!.querySelector("button[aria-label='Mark complete']");
    expect(checkbox).toBeTruthy();
    expect(checkbox!.className).toContain("mt-0.5");
  });

  it("footer row uses overflow-hidden to prevent avatar overflow", () => {
    const { container } = renderKanban({ userInitials: "KM", onToggleComplete: noop });
    const footer = container.querySelector(".overflow-hidden.pb-3");
    expect(footer).toBeTruthy();
  });

  it("avatar wrapper uses shrink-0", () => {
    const { container } = renderKanban({ userInitials: "KM", onToggleComplete: noop });
    const avatarWrappers = container.querySelectorAll(".shrink-0");
    expect(avatarWrappers.length).toBeGreaterThan(0);
  });

  it("snapshot: kanban card structure is stable", () => {
    const { container } = renderKanban({
      onToggleComplete: noop,
      onUpdateTitle: noop,
      userInitials: "KM",
    });
    expect(container.firstChild).toMatchSnapshot();
  });
});

describe("TaskCard — snapshot stability", () => {
  it("snapshot: list card with date/time/priority", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} />
    );
    expect(container.firstChild).toMatchSnapshot();
  });

  it("snapshot: compact list card", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} compact />
    );
    expect(container.firstChild).toMatchSnapshot();
  });
});
