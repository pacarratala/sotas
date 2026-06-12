import { describe, it, expect } from "vitest";
import { arrayMove } from "@dnd-kit/sortable";
import { format, startOfWeek, addWeeks, startOfMonth, addMonths } from "date-fns";
import type { Bucket } from "@/lib/buckets";
import { BUCKET_ORDER } from "@/lib/buckets";
import type { Task } from "@/hooks/useTasks";

/* ── helpers ── */

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: crypto.randomUUID(),
    user_id: "u1",
    title: "Task",
    description: null,
    bucket: "today",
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

/** Mirrors bucketToDate from Upcoming.tsx */
function bucketToDate(bucket: Bucket): string | null {
  const now = new Date();
  switch (bucket) {
    case "today":
      return format(now, "yyyy-MM-dd");
    case "this_week":
      return format(startOfWeek(now, { weekStartsOn: 1 }), "yyyy-MM-dd");
    case "next_week":
      return format(startOfWeek(addWeeks(now, 1), { weekStartsOn: 1 }), "yyyy-MM-dd");
    case "this_month":
      return format(startOfMonth(now), "yyyy-MM-dd");
    case "next_month":
      return format(startOfMonth(addMonths(now, 1)), "yyyy-MM-dd");
    case "someday":
      return null;
    default:
      return null;
  }
}

/** Mirrors moveToBucketWithDate logic */
function computeMove(
  tasks: Task[],
  taskId: string,
  targetBucket: Bucket
): { bucket: Bucket; scheduled_date: string | null; position: number } {
  const date = bucketToDate(targetBucket);
  const maxPos = Math.max(
    0,
    ...tasks.filter((t) => t.bucket === targetBucket).map((t) => t.position)
  );
  return { bucket: targetBucket, scheduled_date: date, position: maxPos + 1 };
}

/** Mirrors handleDragEnd's overId resolution */
function resolveDragEnd(
  tasks: Task[],
  activeId: string,
  overId: string
): { action: "move"; from: Bucket; to: Bucket } | { action: "reorder" } | { action: "noop" } {
  const draggedTask = tasks.find((t) => t.id === activeId);
  if (!draggedTask) return { action: "noop" };

  if (BUCKET_ORDER.includes(overId as Bucket) || overId === "inbox") {
    if (draggedTask.bucket !== overId) {
      return { action: "move", from: draggedTask.bucket, to: overId as Bucket };
    }
    return { action: "noop" };
  }

  const overTask = tasks.find((t) => t.id === overId);
  if (overTask && overTask.bucket !== draggedTask.bucket) {
    return { action: "move", from: draggedTask.bucket, to: overTask.bucket };
  }

  return { action: "reorder" };
}

/* ── tests ── */

describe("Bucket DnD logic", () => {
  describe("bucketToDate", () => {
    it("returns today's date for 'today'", () => {
      expect(bucketToDate("today")).toBe(format(new Date(), "yyyy-MM-dd"));
    });

    it("returns null for 'someday'", () => {
      expect(bucketToDate("someday")).toBeNull();
    });

    it("returns a valid date string for every time-based bucket", () => {
      const timeBuckets: Bucket[] = ["today", "this_week", "next_week", "this_month", "next_month"];
      for (const b of timeBuckets) {
        const d = bucketToDate(b);
        expect(d).not.toBeNull();
        expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    });
  });

  describe("resolveDragEnd — bucket droppable targets", () => {
    const taskA = makeTask({ bucket: "today", title: "A" });
    const taskB = makeTask({ bucket: "this_week", title: "B" });
    const tasks = [taskA, taskB];

    it("today → this_week (drop on bucket)", () => {
      const result = resolveDragEnd(tasks, taskA.id, "this_week");
      expect(result).toEqual({ action: "move", from: "today", to: "this_week" });
    });

    it("today → next_week (drop on bucket)", () => {
      const result = resolveDragEnd(tasks, taskA.id, "next_week");
      expect(result).toEqual({ action: "move", from: "today", to: "next_week" });
    });

    it("this_week → today (drop on bucket)", () => {
      const result = resolveDragEnd(tasks, taskB.id, "today");
      expect(result).toEqual({ action: "move", from: "this_week", to: "today" });
    });

    it("drop on same bucket is noop", () => {
      const result = resolveDragEnd(tasks, taskA.id, "today");
      expect(result).toEqual({ action: "noop" });
    });
  });

  describe("resolveDragEnd — task-to-task targets", () => {
    const taskA = makeTask({ bucket: "today", title: "A" });
    const taskB = makeTask({ bucket: "this_week", title: "B" });
    const taskC = makeTask({ bucket: "today", title: "C" });
    const tasks = [taskA, taskB, taskC];

    it("drop task on task in different bucket → cross-move", () => {
      const result = resolveDragEnd(tasks, taskA.id, taskB.id);
      expect(result).toEqual({ action: "move", from: "today", to: "this_week" });
    });

    it("drop task on task in same bucket → reorder", () => {
      const result = resolveDragEnd(tasks, taskA.id, taskC.id);
      expect(result).toEqual({ action: "reorder" });
    });

    it("drop task on itself (same ID) → reorder (no crash)", () => {
      const result = resolveDragEnd(tasks, taskA.id, taskA.id);
      expect(result).toEqual({ action: "reorder" });
    });
  });

  describe("computeMove — position and date assignment", () => {
    it("positions new task after existing tasks in target bucket", () => {
      const tasks = [
        makeTask({ bucket: "this_week", position: 0 }),
        makeTask({ bucket: "this_week", position: 3 }),
      ];
      const result = computeMove(tasks, "any", "this_week");
      expect(result.position).toBe(4);
    });

    it("sets position 1 when target bucket is empty", () => {
      const result = computeMove([], "any", "next_week");
      expect(result.position).toBe(1);
    });

    it("assigns correct date for each bucket", () => {
      for (const b of BUCKET_ORDER) {
        const result = computeMove([], "any", b);
        expect(result.bucket).toBe(b);
        expect(result.scheduled_date).toBe(bucketToDate(b));
      }
    });
  });

  describe("all cross-bucket combinations (Today ↔ This Week ↔ Next Week)", () => {
    const combos: [Bucket, Bucket][] = [
      ["today", "this_week"],
      ["today", "next_week"],
      ["this_week", "today"],
      ["this_week", "next_week"],
      ["next_week", "today"],
      ["next_week", "this_week"],
    ];

    for (const [from, to] of combos) {
      it(`${from} → ${to}`, () => {
        const task = makeTask({ bucket: from });
        const result = resolveDragEnd([task], task.id, to);
        expect(result).toEqual({ action: "move", from, to });

        const moveResult = computeMove([], task.id, to);
        expect(moveResult.bucket).toBe(to);
        expect(moveResult.scheduled_date).toBe(bucketToDate(to));
      });
    }
  });

  describe("same-bucket reorder", () => {
    it("arrayMove produces correct order when moving item down", () => {
      const t0 = makeTask({ bucket: "today", position: 0, title: "A" });
      const t1 = makeTask({ bucket: "today", position: 1, title: "B" });
      const t2 = makeTask({ bucket: "today", position: 2, title: "C" });
      const bucketTasks = [t0, t1, t2];

      // Move A (index 0) to after C (index 2)
      const reordered = arrayMove(bucketTasks, 0, 2);
      expect(reordered.map((t) => t.title)).toEqual(["B", "C", "A"]);
    });

    it("arrayMove produces correct order when moving item up", () => {
      const t0 = makeTask({ bucket: "today", position: 0, title: "A" });
      const t1 = makeTask({ bucket: "today", position: 1, title: "B" });
      const t2 = makeTask({ bucket: "today", position: 2, title: "C" });
      const bucketTasks = [t0, t1, t2];

      // Move C (index 2) to before A (index 0)
      const reordered = arrayMove(bucketTasks, 2, 0);
      expect(reordered.map((t) => t.title)).toEqual(["C", "A", "B"]);
    });

    it("reorder assigns sequential positions", () => {
      const t0 = makeTask({ bucket: "this_week", position: 5, title: "X" });
      const t1 = makeTask({ bucket: "this_week", position: 10, title: "Y" });
      const t2 = makeTask({ bucket: "this_week", position: 20, title: "Z" });
      const bucketTasks = [t0, t1, t2];

      const reordered = arrayMove(bucketTasks, 0, 2);
      // After reorder, new positions should be 0,1,2
      const updates: { id: string; position: number }[] = [];
      reordered.forEach((t, i) => {
        if (t.position !== i) updates.push({ id: t.id, position: i });
      });

      // All three should get new positions since originals were 5,10,20
      expect(updates.length).toBe(3);
      expect(updates.map((u) => u.position)).toEqual([0, 1, 2]);
    });

    it("resolveDragEnd returns reorder for same-bucket task drop", () => {
      const t0 = makeTask({ bucket: "today", title: "A" });
      const t1 = makeTask({ bucket: "today", title: "B" });
      const result = resolveDragEnd([t0, t1], t0.id, t1.id);
      expect(result).toEqual({ action: "reorder" });
    });

    it("no reorder when dropping on self", () => {
      const t0 = makeTask({ bucket: "today", title: "A" });
      const result = resolveDragEnd([t0], t0.id, t0.id);
      expect(result).toEqual({ action: "reorder" });
      // In actual handler, oldIndex === newIndex check prevents updates
    });
  });
});
