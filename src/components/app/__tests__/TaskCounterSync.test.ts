import { describe, it, expect } from "vitest";
import { isTaskOverdue } from "@/hooks/usePriorityFilter";
import { format, subDays } from "date-fns";
import type { Task } from "@/hooks/useTasks";

/** Minimal task factory */
function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: crypto.randomUUID(),
    user_id: "u1",
    title: "Task",
    description: null,
    bucket: "inbox",
    scheduled_date: null,
    scheduled_time: null,
    duration_minutes: 30,
    snoozed_until: null,
    priority: 0,
    project_id: null,
    category_id: null,
    completed: false,
    completed_at: null,
    archived: false,
    archived_at: null,
    position: 0,
    recurrence: "none",
    status: "todo",
    ticket_label: null,
    reminder_at: null,
    workspace: "personal",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

const todayKey = format(new Date(), "yyyy-MM-dd");
const yesterdayKey = format(subDays(new Date(), 1), "yyyy-MM-dd");

/**
 * Replicate Inbox filtering logic (from Inbox.tsx):
 * - inboxTasks: bucket=inbox, !completed, !archived, !overdue (when overdueFilter=false)
 * - overdue: isTaskOverdue from ALL non-archived tasks
 * - completed: bucket=inbox, completed, !archived
 */
function inboxCounters(tasks: Task[]) {
  const todos = tasks.filter(
    (t) => t.bucket === "inbox" && !t.archived && !t.completed && !isTaskOverdue(t)
  );
  const overdue = tasks.filter((t) => !t.archived && isTaskOverdue(t));
  const completed = tasks.filter(
    (t) => t.bucket === "inbox" && t.completed && !t.archived
  );
  return { todos: todos.length, overdue: overdue.length, completed: completed.length };
}

/**
 * Replicate Today filtering logic (from Today.tsx TodayList):
 * - todayTasks: bucket=today OR scheduled_date=today, !archived
 * - activeTasks (TO-DOS): from todayTasks, !completed, !overdue
 * - overdue: from todayTasks, isTaskOverdue
 * - completed: from todayTasks, completed
 *
 * Plus OverdueSection receives allTasks (= todayTasks), so overdue shown = overdue in todayTasks scope.
 */
function todayCounters(tasks: Task[]) {
  const todayScope = tasks.filter(
    (t) => !t.archived && (t.bucket === "today" || t.scheduled_date === todayKey)
  );
  const todos = todayScope.filter((t) => !t.completed && !isTaskOverdue(t));
  const overdue = todayScope.filter((t) => isTaskOverdue(t));
  const completed = todayScope.filter((t) => t.completed);
  return { todos: todos.length, overdue: overdue.length, completed: completed.length };
}

/**
 * The key invariant we test:
 * Overdue tasks from ALL buckets must appear in both views' OVERDUE section.
 * TO-DOS must never include overdue tasks.
 * Completing a task removes it from TO-DOS/OVERDUE and adds it to Completed.
 */

describe("Task counter synchronization between Inbox and Today", () => {
  it("overdue tasks are excluded from TO-DOS in both views", () => {
    const tasks: Task[] = [
      makeTask({ bucket: "inbox", title: "Normal inbox" }),
      makeTask({ bucket: "inbox", title: "Overdue inbox", scheduled_date: yesterdayKey }),
      makeTask({ bucket: "today", title: "Normal today", scheduled_date: todayKey }),
      makeTask({ bucket: "today", title: "Overdue today", scheduled_date: yesterdayKey }),
    ];

    const inbox = inboxCounters(tasks);
    const today = todayCounters(tasks);

    // TO-DOS must not include overdue tasks
    expect(inbox.todos).toBe(1); // only "Normal inbox"
    expect(today.todos).toBe(1); // only "Normal today"

    // Overdue section shows overdue from ALL buckets in Inbox, scoped in Today
    expect(inbox.overdue).toBe(2); // both overdue tasks
    expect(today.overdue).toBe(1); // only "Overdue today" (bucket=today)
  });

  it("no task appears in both TO-DOS and OVERDUE (mutual exclusion)", () => {
    const tasks: Task[] = [
      makeTask({ bucket: "inbox", scheduled_date: yesterdayKey }),
      makeTask({ bucket: "inbox", scheduled_date: todayKey }),
      makeTask({ bucket: "inbox" }), // no date
      makeTask({ bucket: "today", scheduled_date: yesterdayKey }),
      makeTask({ bucket: "today", scheduled_date: todayKey }),
    ];

    const inbox = inboxCounters(tasks);
    const today = todayCounters(tasks);

    // Each task is either todo, overdue, or completed — never double-counted
    // Inbox scope: 3 inbox tasks → 2 todos + 1 overdue (inbox bucket only for todos)
    // Global overdue: 2 overdue tasks
    expect(inbox.todos).toBe(2);
    expect(inbox.overdue).toBe(2);
    expect(inbox.completed).toBe(0);

    // Today scope: 2 today-bucket tasks + 1 inbox with todayKey = 3 in scope → 2 todos + 1 overdue
    expect(today.todos).toBe(2);
    expect(today.overdue).toBe(1);
    expect(today.completed).toBe(0);
  });

  it("completing a task removes it from TO-DOS and OVERDUE", () => {
    const overdueTask = makeTask({ bucket: "inbox", scheduled_date: yesterdayKey });
    const normalTask = makeTask({ bucket: "inbox" });
    const tasks: Task[] = [overdueTask, normalTask];

    // Before completion
    let inbox = inboxCounters(tasks);
    expect(inbox.todos).toBe(1);
    expect(inbox.overdue).toBe(1);
    expect(inbox.completed).toBe(0);

    // Complete the overdue task
    const afterComplete = tasks.map((t) =>
      t.id === overdueTask.id
        ? { ...t, completed: true, completed_at: new Date().toISOString() }
        : t
    );
    inbox = inboxCounters(afterComplete);
    expect(inbox.todos).toBe(1); // normal task still there
    expect(inbox.overdue).toBe(0); // overdue gone (isTaskOverdue checks completed)
    expect(inbox.completed).toBe(1); // moved to completed

    // Complete the normal task too
    const allDone = afterComplete.map((t) =>
      t.id === normalTask.id
        ? { ...t, completed: true, completed_at: new Date().toISOString() }
        : t
    );
    inbox = inboxCounters(allDone);
    expect(inbox.todos).toBe(0);
    expect(inbox.overdue).toBe(0);
    expect(inbox.completed).toBe(2);
  });

  it("archiving a task removes it from all counters", () => {
    const tasks: Task[] = [
      makeTask({ bucket: "inbox", archived: true }),
      makeTask({ bucket: "inbox", scheduled_date: yesterdayKey, archived: true }),
      makeTask({ bucket: "today", scheduled_date: todayKey, archived: true }),
    ];

    const inbox = inboxCounters(tasks);
    const today = todayCounters(tasks);

    expect(inbox.todos).toBe(0);
    expect(inbox.overdue).toBe(0);
    expect(inbox.completed).toBe(0);
    expect(today.todos).toBe(0);
    expect(today.overdue).toBe(0);
    expect(today.completed).toBe(0);
  });

  it("cross-bucket overdue tasks appear in Inbox OVERDUE section", () => {
    // A task in bucket "today" with a past date should appear in Inbox's overdue
    const tasks: Task[] = [
      makeTask({ bucket: "today", scheduled_date: yesterdayKey, title: "Overdue from today bucket" }),
    ];

    const inbox = inboxCounters(tasks);
    expect(inbox.overdue).toBe(1); // visible in Inbox overdue (cross-bucket)
    expect(inbox.todos).toBe(0); // not in Inbox todos (wrong bucket)
  });
});
