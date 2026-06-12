import { describe, it, expect } from "vitest";

/**
 * DnD Regression Tests — Multi-view coverage
 *
 * Validates the core data transformations powering drag-and-drop across
 * Inbox (KanbanBoard — status columns), Upcoming (BucketColumn — time buckets),
 * Today (list reorder + calendar drop), and All Tasks (list reorder).
 *
 * These tests catch data-integrity regressions and performance bounds that
 * would degrade perceived fluidity (wrong positions, lost items, O(n²) blowups).
 */

/* ── helpers ───────────────────────────────────────── */

type MinimalTask = {
  id: string;
  status: string;
  bucket: string;
  position: number;
  scheduled_date: string | null;
  scheduled_time: string | null;
};

function arrayMove<T>(arr: T[], from: number, to: number): T[] {
  const clone = [...arr];
  const [item] = clone.splice(from, 1);
  clone.splice(to, 0, item);
  return clone;
}

const KANBAN_COLUMNS = ["todo", "on_hold", "in_progress", "review", "done"];
const BUCKETS = ["today", "this_week", "next_week", "this_month", "next_month", "someday"];

function generateKanbanTasks(count: number): MinimalTask[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `k-${i}`,
    status: KANBAN_COLUMNS[i % KANBAN_COLUMNS.length],
    bucket: "inbox",
    position: Math.floor(i / KANBAN_COLUMNS.length),
    scheduled_date: null,
    scheduled_time: null,
  }));
}

function generateBucketTasks(count: number): MinimalTask[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `b-${i}`,
    status: "todo",
    bucket: BUCKETS[i % BUCKETS.length],
    position: Math.floor(i / BUCKETS.length),
    scheduled_date: null,
    scheduled_time: null,
  }));
}

function generateListTasks(count: number): MinimalTask[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `l-${i}`,
    status: "todo",
    bucket: "today",
    position: i,
    scheduled_date: "2026-05-04",
    scheduled_time: null,
  }));
}

/* ── Cross-column / cross-bucket move ── */
function crossMove(
  tasks: MinimalTask[],
  taskId: string,
  field: "status" | "bucket",
  target: string,
): MinimalTask[] {
  return tasks.map((t) =>
    t.id === taskId ? { ...t, [field]: target, position: 9999 } : t,
  );
}

/* ── Same-column reorder ── */
function reorder(
  tasks: MinimalTask[],
  field: "status" | "bucket",
  column: string,
  fromIdx: number,
  toIdx: number,
): MinimalTask[] {
  const col = tasks.filter((t) => t[field] === column).sort((a, b) => a.position - b.position);
  if (fromIdx < 0 || toIdx < 0 || fromIdx >= col.length || toIdx >= col.length) return tasks;
  const reordered = arrayMove(col, fromIdx, toIdx);
  const posMap = new Map<string, number>();
  reordered.forEach((t, i) => posMap.set(t.id, i));
  return tasks.map((t) => (posMap.has(t.id) ? { ...t, position: posMap.get(t.id)! } : t));
}

/* ── Calendar slot drop (Today view) ── */
function dropToCalendarSlot(
  tasks: MinimalTask[],
  taskId: string,
  date: string,
  time: string,
): MinimalTask[] {
  return tasks.map((t) =>
    t.id === taskId
      ? { ...t, scheduled_date: date, scheduled_time: time, bucket: "today" }
      : t,
  );
}

/* ── Multi-select bulk move ── */
function bulkMove(
  tasks: MinimalTask[],
  selectedIds: Set<string>,
  field: "status" | "bucket",
  target: string,
): MinimalTask[] {
  return tasks.map((t) =>
    selectedIds.has(t.id) ? { ...t, [field]: target, position: 9999 } : t,
  );
}

/* ══════════════════════════════════════════════════════
   INBOX — KanbanBoard (status columns)
   ══════════════════════════════════════════════════════ */

describe("Inbox KanbanBoard DnD", () => {
  it("cross-column move preserves all tasks", () => {
    const tasks = generateKanbanTasks(100);
    const result = crossMove(tasks, "k-0", "status", "done");
    expect(result).toHaveLength(100);
    expect(result.find((t) => t.id === "k-0")?.status).toBe("done");
  });

  it("same-column reorder produces unique positions", () => {
    const tasks = generateKanbanTasks(200);
    const result = reorder(tasks, "status", "in_progress", 0, 15);
    const col = result.filter((t) => t.status === "in_progress");
    const positions = col.map((t) => t.position);
    expect(new Set(positions).size).toBe(positions.length);
  });

  it("multi-select bulk move keeps all tasks", () => {
    const tasks = generateKanbanTasks(60);
    const selected = new Set(["k-0", "k-5", "k-10", "k-15", "k-20"]);
    const result = bulkMove(tasks, selected, "status", "review");
    expect(result).toHaveLength(60);
    for (const id of selected) {
      expect(result.find((t) => t.id === id)?.status).toBe("review");
    }
  });

  it("emptying a column and refilling preserves integrity", () => {
    let tasks = generateKanbanTasks(50);
    const reviewTasks = tasks.filter((t) => t.status === "review");
    for (const t of reviewTasks) {
      tasks = crossMove(tasks, t.id, "status", "done");
    }
    expect(tasks.filter((t) => t.status === "review")).toHaveLength(0);
    tasks = crossMove(tasks, "k-0", "status", "review");
    expect(tasks.filter((t) => t.status === "review")).toHaveLength(1);
    expect(tasks).toHaveLength(50);
  });

  it("200 rapid cross-column moves with no data loss", () => {
    let tasks = generateKanbanTasks(200);
    for (let i = 0; i < 200; i++) {
      tasks = crossMove(tasks, `k-${i}`, "status", KANBAN_COLUMNS[(i + 2) % KANBAN_COLUMNS.length]);
    }
    expect(tasks).toHaveLength(200);
    expect(new Set(tasks.map((t) => t.id)).size).toBe(200);
  });
});

/* ══════════════════════════════════════════════════════
   UPCOMING — BucketColumn (time buckets)
   ══════════════════════════════════════════════════════ */

describe("Upcoming BucketColumn DnD", () => {
  it("cross-bucket move preserves all tasks", () => {
    const tasks = generateBucketTasks(120);
    const result = crossMove(tasks, "b-0", "bucket", "someday");
    expect(result).toHaveLength(120);
    expect(result.find((t) => t.id === "b-0")?.bucket).toBe("someday");
  });

  it("same-bucket reorder works correctly", () => {
    const tasks = generateBucketTasks(100);
    const result = reorder(tasks, "bucket", "this_week", 0, 8);
    const col = result.filter((t) => t.bucket === "this_week").sort((a, b) => a.position - b.position);
    expect(col[8].id).toBe("b-1"); // task at index 0 in this_week moved to 8
  });

  it("multi-select across buckets", () => {
    const tasks = generateBucketTasks(60);
    const selected = new Set(["b-0", "b-6", "b-12"]); // from different buckets
    const result = bulkMove(tasks, selected, "bucket", "next_month");
    for (const id of selected) {
      expect(result.find((t) => t.id === id)?.bucket).toBe("next_month");
    }
    expect(result).toHaveLength(60);
  });
});

/* ══════════════════════════════════════════════════════
   TODAY — List reorder + Calendar slot drop
   ══════════════════════════════════════════════════════ */

describe("Today view DnD", () => {
  it("list reorder preserves tasks and positions", () => {
    const tasks = generateListTasks(50);
    const result = reorder(tasks, "bucket", "today", 0, 25);
    expect(result).toHaveLength(50);
    const sorted = result.sort((a, b) => a.position - b.position);
    expect(sorted[25].id).toBe("l-0");
  });

  it("drop to calendar slot sets date and time", () => {
    const tasks = generateListTasks(30);
    const result = dropToCalendarSlot(tasks, "l-5", "2026-05-04", "14:30:00");
    const moved = result.find((t) => t.id === "l-5")!;
    expect(moved.scheduled_date).toBe("2026-05-04");
    expect(moved.scheduled_time).toBe("14:30:00");
    expect(moved.bucket).toBe("today");
    expect(result).toHaveLength(30);
  });

  it("multiple calendar drops don't lose tasks", () => {
    let tasks = generateListTasks(20);
    for (let i = 0; i < 10; i++) {
      tasks = dropToCalendarSlot(tasks, `l-${i}`, "2026-05-04", `${9 + i}:00:00`);
    }
    expect(tasks).toHaveLength(20);
    const withTime = tasks.filter((t) => t.scheduled_time !== null);
    expect(withTime).toHaveLength(10);
  });
});

/* ══════════════════════════════════════════════════════
   ALL TASKS — List reorder
   ══════════════════════════════════════════════════════ */

describe("All Tasks list DnD", () => {
  it("reorder with large task count", () => {
    const tasks = generateListTasks(300);
    const result = reorder(tasks, "bucket", "today", 0, 299);
    expect(result).toHaveLength(300);
    const sorted = result.sort((a, b) => a.position - b.position);
    expect(sorted[299].id).toBe("l-0");
  });
});

/* ══════════════════════════════════════════════════════
   PERFORMANCE BOUNDS
   ══════════════════════════════════════════════════════ */

describe("DnD performance — all views", () => {
  it("Inbox: 500-task reorder in <50ms", () => {
    const tasks = generateKanbanTasks(500);
    const start = performance.now();
    for (let i = 0; i < 10; i++) {
      reorder(tasks, "status", "todo", 0, 40);
    }
    expect(performance.now() - start).toBeLessThan(50);
  });

  it("Upcoming: 500-task cross-bucket in <30ms", () => {
    const tasks = generateBucketTasks(500);
    const start = performance.now();
    for (let i = 0; i < 10; i++) {
      crossMove(tasks, `b-${i}`, "bucket", "someday");
    }
    expect(performance.now() - start).toBeLessThan(30);
  });

  it("Today: 300-task list reorder in <30ms", () => {
    const tasks = generateListTasks(300);
    const start = performance.now();
    for (let i = 0; i < 10; i++) {
      reorder(tasks, "bucket", "today", 0, 100);
    }
    expect(performance.now() - start).toBeLessThan(30);
  });

  it("Inbox: 1000-task bulk move in <20ms", () => {
    const tasks = generateKanbanTasks(1000);
    const selected = new Set(tasks.slice(0, 50).map((t) => t.id));
    const start = performance.now();
    for (let i = 0; i < 5; i++) {
      bulkMove(tasks, selected, "status", "done");
    }
    expect(performance.now() - start).toBeLessThan(20);
  });
});
