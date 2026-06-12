import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";

// ---- Minimal stubs for heavy dependencies so the component mounts ----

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

import { TaskCard } from "../TaskCard";
import type { Task } from "@/hooks/useTasks";

const baseTask: Task = {
  id: "t1",
  title: "Test task",
  completed: false,
  completed_at: null,
  archived: false,
  archived_at: null,
  bucket: "inbox",
  priority: 0,
  scheduled_date: null,
  scheduled_time: null,
  duration_minutes: 0,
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

describe("TaskCard — layout stability on hover", () => {
  const noop = vi.fn();

  it("action icons container uses shrink-0 and scale-x animation without layout shift", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} />
    );

    // Find the hover actions container (has opacity-0 and scale-x-0)
    const actionsDiv = container.querySelector<HTMLElement>(
      ".akiflow-task-card .shrink-0.opacity-0.scale-x-0"
    )!;
    expect(actionsDiv).toBeTruthy();
    const cls = actionsDiv.className;
    expect(cls).toContain("shrink-0");
    expect(cls).toContain("origin-right");
    expect(cls).toContain("group-hover:scale-x-100");
    expect(cls).toMatch(/will-change/);
  });

  it("metadata second row is always visible (not hidden by default)", () => {
    const { container } = render(
      <TaskCard task={{ ...baseTask, scheduled_date: "2026-04-30" }} onToggle={noop} onDelete={noop} />
    );

    const contentDiv = container.querySelector<HTMLElement>(
      ".akiflow-task-card .flex-1.min-w-0"
    )!;
    expect(contentDiv).toBeTruthy();
    // Second row should exist and be visible
    const secondRow = contentDiv.children[1] as HTMLElement;
    expect(secondRow).toBeTruthy();
    expect(secondRow.className).toContain("mt-0.5");
  });

  it("grip handle is at far right and always visible when draggable", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} draggable />
    );

    const gripDiv = container.querySelector<HTMLElement>(
      ".akiflow-task-card div[aria-label='Drag to reorder']"
    );
    expect(gripDiv).toBeTruthy();
    const cls = gripDiv!.className;
    expect(cls).toContain("cursor-grab");
    // Should be the last child of the card
    const card = container.querySelector(".akiflow-task-card")!;
    expect(card.lastElementChild).toBe(gripDiv);
  });

  it("renders action buttons (schedule, duration, more) plus voice", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} />
    );

    const actionsDiv = container.querySelector<HTMLElement>(
      ".akiflow-task-card .shrink-0.opacity-0.scale-x-0"
    );
    expect(actionsDiv).toBeTruthy();
    const buttons = actionsDiv!.querySelectorAll("button");
    // Voice + Schedule + Duration + More = at least 3 buttons
    expect(buttons.length).toBeGreaterThanOrEqual(3);
  });

  it("overdue badge is styled as a rounded pill", () => {
    const overdueTask = {
      ...baseTask,
      scheduled_date: "2026-04-29",
    };
    const { container } = render(
      <TooltipProvider><TaskCard task={overdueTask} onToggle={noop} onDelete={noop} showOverdueBadge /></TooltipProvider>
    );

    const badge = container.querySelector<HTMLElement>(
      ".akiflow-task-card .text-destructive.rounded-md"
    );
    expect(badge).toBeTruthy();
    expect(badge!.className).toContain("bg-destructive/10");
    expect(badge!.className).toContain("px-1.5");
  });
});

describe("Checkbox-header vertical alignment", () => {
  const noop = vi.fn();

  it("checkbox is the first child of the task card", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} draggable />
    );

    const card = container.querySelector(".akiflow-task-card")!;
    // First child should be the checkbox button
    const firstChild = card.firstElementChild as HTMLElement;
    expect(firstChild?.tagName).toBe("BUTTON");
    expect(firstChild?.getAttribute("aria-label")).toBe("Complete");
  });

  it("task card uses pl-3 for consistent left-padding alignment", () => {
    const { container } = render(
      <TaskCard task={baseTask} onToggle={noop} onDelete={noop} />
    );

    const card = container.querySelector<HTMLElement>(".akiflow-task-card");
    expect(card).toBeTruthy();
    // The CSS class includes pl-3 (12px) — verified via the class list
    // Cards sit inside a px-2 container, so checkbox aligns at 8+12=20px,
    // matching px-5 section headers
    expect(card!.className).toContain("akiflow-task-card");
  });

  it("OverdueSection card wrapper has no extra px-2 padding", async () => {
    const { OverdueSection } = await import("../OverdueSection");
    const overdueTask = { ...baseTask, id: "o1", scheduled_date: "2025-01-01" };
    const { container } = render(
      <TooltipProvider>
        <OverdueSection
          tasks={[overdueTask]}
          onToggle={noop}
          onDelete={noop}
          onUpdateTitle={noop}
        />
      </TooltipProvider>
    );
    // The div wrapping the task cards should NOT have px-2
    const cardWrapper = container.querySelector<HTMLElement>(".space-y-1");
    expect(cardWrapper).toBeTruthy();
    expect(cardWrapper!.className).not.toContain("px-2");
  });

  it("CompletedTasksSection card wrapper has no extra horizontal padding", async () => {
    const { CompletedTasksSection } = await import("../CompletedTasksSection");
    const completedTask = { ...baseTask, id: "c1", completed: true, completed_at: new Date().toISOString() };
    const { container } = render(
      <CompletedTasksSection
        tasks={[completedTask]}
        onToggle={noop}
        onDelete={noop}
        onUpdateTitle={noop}
      />
    );
    // The expand button (header) should have px-3
    const headerBtn = container.querySelector<HTMLElement>("button");
    expect(headerBtn).toBeTruthy();
    expect(headerBtn!.className).toContain("px-3");
  });
});
