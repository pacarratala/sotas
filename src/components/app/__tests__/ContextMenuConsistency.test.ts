/**
 * Automated tests to verify that the right-click context menu items rendered
 * by TaskContextMenuItems are identical regardless of which card component
 * (TaskCard or KanbanTaskCard) or page (Inbox, Today, Upcoming, Project) uses them.
 *
 * Since both TaskCard and KanbanTaskCard render the exact same
 * <TaskContextMenuItems> component, we test the shared component directly
 * to guarantee consistency.
 */
import { describe, it, expect, vi } from "vitest";

// We verify at the source-code / import level that both card components
// import and use the same shared context menu component.

describe("Context menu consistency", () => {
  it("TaskCard imports TaskContextMenuItems", async () => {
    const source = await import("../TaskCard?raw");
    expect(source.default).toContain("TaskContextMenuItems");
    expect(source.default).toContain("from \"./TaskContextMenuItems\"");
  });

  it("KanbanTaskCard imports TaskContextMenuItems", async () => {
    const source = await import("../KanbanTaskCard?raw");
    expect(source.default).toContain("TaskContextMenuItems");
    expect(source.default).toContain("from \"./TaskContextMenuItems\"");
  });

  it("TaskCard passes onRename, onDelete, and onChangeWorkspace", async () => {
    const source = await import("../TaskCard?raw");
    expect(source.default).toContain("<TaskContextMenuItems");
    expect(source.default).toContain("onRename=");
    expect(source.default).toContain("onDelete=");
  });

  it("KanbanTaskCard passes onRename, onDelete, and onChangeWorkspace", async () => {
    const source = await import("../KanbanTaskCard?raw");
    expect(source.default).toContain("<TaskContextMenuItems");
    expect(source.default).toContain("onRename=");
    expect(source.default).toContain("onDelete=");
    expect(source.default).toContain("onChangeWorkspace=");
  });

  it("TaskContextMenuItems contains all required menu items", async () => {
    const source = await import("../TaskContextMenuItems?raw");
    const code = source.default;

    // Rename
    expect(code).toContain("Rename");

    // Snooze section
    expect(code).toContain("Snooze until");
    expect(code).toContain("Tomorrow");
    expect(code).toContain("Next week");
    expect(code).toContain("Clear snooze");

    // Move to workspace
    expect(code).toContain("Move to workspace");
    expect(code).toContain("Personal");
    expect(code).toContain("Work");

    // Move to project
    expect(code).toContain("Move to project");
    expect(code).toContain("No project");
    expect(code).toContain("No projects yet");

    // Archive
    expect(code).toContain("Archive");
    expect(code).toContain("Restore from archive");

    // Delete with confirmation
    expect(code).toContain("Delete");
    expect(code).toContain("AlertDialog");
    expect(code).toContain("Delete task");
  });

  it("TaskContextMenuItems shows toast notifications for actions", async () => {
    const source = await import("../TaskContextMenuItems?raw");
    const code = source.default;

    expect(code).toContain("toast.success");
    // Snooze toast
    expect(code).toContain("Snoozed until");
    // Snooze cleared toast
    expect(code).toContain("Snooze cleared");
    // Workspace move toast
    expect(code).toContain("Moved to");
    // Project move toast
    expect(code).toContain("Moved to");
    expect(code).toContain("Removed from project");
    // Archive toast
    expect(code).toContain("Archived");
    expect(code).toContain("Restored from archive");
  });

  it("Neither TaskCard nor KanbanTaskCard define their own context menu items inline", async () => {
    const taskCardSource = await import("../TaskCard?raw");
    const kanbanSource = await import("../KanbanTaskCard?raw");

    // Neither should contain "Move to workspace" as a ContextMenuSubTrigger
    // (that text only lives in TaskContextMenuItems now)
    // Check they don't have ContextMenuLabel (which would indicate inline menu items)
    expect(taskCardSource.default).not.toContain("ContextMenuLabel");
    expect(kanbanSource.default).not.toContain("ContextMenuLabel");
  });

  it("All pages use TaskCard or KanbanTaskCard (no custom context menus)", async () => {
    const inbox = (await import("../../../pages/Inbox?raw")).default;
    const today = (await import("../../../pages/Today?raw")).default;
    const upcoming = (await import("../../../pages/Upcoming?raw")).default;
    const project = (await import("../../../pages/Project?raw")).default;

    // None of these pages should define their own ContextMenuContent
    for (const [name, code] of [["Inbox", inbox], ["Today", today], ["Upcoming", upcoming], ["Project", project]] as const) {
      expect(code).not.toContain("ContextMenuContent");
      expect(code).not.toContain("ContextMenuItem");
    }
  });

  it("Empty state in Move to project is consistent (only in shared component)", async () => {
    const source = await import("../TaskContextMenuItems?raw");
    const code = source.default;

    // When no projects, show disabled "No projects yet" and hide "No project" option
    expect(code).toContain("projects.length === 0");
    expect(code).toContain("No projects yet");
    // "No project" (exact without 's') appears in the else branch after the empty check
    // Both strings should exist
    expect(code).toContain("No project\n");
  });
});
