import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ProjectTree } from "../ProjectTree";
import type { Project } from "@/hooks/useProjects";
import { toast } from "sonner";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

// Mock useNavigate
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return { ...actual, useNavigate: () => vi.fn() };
});

// Mock dnd-kit
vi.mock("@dnd-kit/core", () => ({
  DndContext: ({ children }: any) => <div>{children}</div>,
  DragOverlay: () => null,
  useDraggable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, isDragging: false }),
  useDroppable: () => ({ setNodeRef: vi.fn(), isOver: false }),
  useSensor: vi.fn(),
  useSensors: () => [],
  PointerSensor: vi.fn(),
}));

const baseProject: Project = {
  id: "p1",
  user_id: "u1",
  name: "Test Project",
  description: null,
  color: "#7C3AED",
  icon: "project",
  position: 0,
  parent_id: null,
  archived: false,
  workspace: "personal",
  team_id: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const folder: Project = {
  ...baseProject,
  id: "f1",
  name: "Test Folder",
  icon: "folder",
  parent_id: "p1",
};

function renderTree(props: Partial<Parameters<typeof ProjectTree>[0]> = {}) {
  const defaults = {
    projects: [baseProject, folder],
    pathname: "/project/p1",
    onMove: vi.fn(),
    onRequestDelete: vi.fn(),
    onUpdate: vi.fn(),
    onAddFolder: vi.fn(),
    onArchive: vi.fn(),
  };
  return render(
    <MemoryRouter initialEntries={["/project/p1"]}>
      <ProjectTree {...defaults} {...props} />
    </MemoryRouter>
  );
}

describe("Context menu actions", () => {
  it("rename option triggers inline rename mode after menu closes", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    // Right-click on project name
    const projectLink = screen.getByText("Test Project");
    fireEvent.contextMenu(projectLink);

    // Wait for context menu
    const renameBtn = await screen.findByText("Rename");
    fireEvent.click(renameBtn);

    // After timeout, rename input should appear
    await waitFor(() => {
      const input = screen.getByDisplayValue("Test Project");
      expect(input).toBeInTheDocument();
    }, { timeout: 500 });
  });

  it("archive option calls onArchive with project id", async () => {
    const onArchive = vi.fn();
    renderTree({ onArchive });

    const projectLink = screen.getByText("Test Project");
    fireEvent.contextMenu(projectLink);

    const archiveBtn = await screen.findByText(/Archive/);
    fireEvent.click(archiveBtn);

    expect(onArchive).toHaveBeenCalledWith("p1");
  });

  it("delete option calls onRequestDelete with correct payload", async () => {
    const onRequestDelete = vi.fn();
    renderTree({ onRequestDelete });

    const projectLink = screen.getByText("Test Project");
    fireEvent.contextMenu(projectLink);

    const deleteBtn = await screen.findByText("Delete");
    fireEvent.click(deleteBtn);

    expect(onRequestDelete).toHaveBeenCalledWith({
      id: "p1",
      name: "Test Project",
      isFolder: false,
    });
  });

  it("delete on folder passes isFolder: true", async () => {
    const onRequestDelete = vi.fn();
    renderTree({ onRequestDelete });

    const folderLink = screen.getByText("Test Folder");
    fireEvent.contextMenu(folderLink);

    const deleteBtn = await screen.findByText("Delete");
    fireEvent.click(deleteBtn);

    expect(onRequestDelete).toHaveBeenCalledWith({
      id: "f1",
      name: "Test Folder",
      isFolder: true,
    });
  });

  it("inline rename can be submitted with Enter", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    const projectLink = screen.getByText("Test Project");
    fireEvent.contextMenu(projectLink);

    const renameBtn = await screen.findByText("Rename");
    fireEvent.click(renameBtn);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Test Project")).toBeInTheDocument();
    }, { timeout: 500 });

    const input = screen.getByDisplayValue("Test Project");
    fireEvent.change(input, { target: { value: "Renamed" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onUpdate).toHaveBeenCalledWith("p1", { name: "Renamed" });
  });

  it("keeps inline rename open after right-click until confirm or cancel", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    fireEvent.contextMenu(screen.getByText("Test Project"));
    fireEvent.click(await screen.findByText("Rename"));

    const input = await screen.findByDisplayValue("Test Project");
    fireEvent.blur(input, { relatedTarget: document.body });
    fireEvent.mouseDown(document.body);
    fireEvent.click(document.body);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Test Project")).toBeInTheDocument();
    });
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("inline rename stays open through mobile touchstart/touchend while input is active", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    fireEvent.contextMenu(screen.getByText("Test Project"));
    fireEvent.click(await screen.findByText("Rename"));

    const input = await screen.findByDisplayValue("Test Project");
    const editor = screen.getByTestId("rename-editor-p1");
    input.focus();
    fireEvent.touchStart(editor, { touches: [{ clientY: 120 }] });
    fireEvent.touchEnd(editor, { changedTouches: [{ clientY: 121 }] });

    expect(screen.getByDisplayValue("Test Project")).toBeInTheDocument();
    expect(document.activeElement).toBe(input);
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("inline rename can be cancelled with Escape", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    const projectLink = screen.getByText("Test Project");
    fireEvent.contextMenu(projectLink);

    const renameBtn = await screen.findByText("Rename");
    fireEvent.click(renameBtn);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Test Project")).toBeInTheDocument();
    }, { timeout: 500 });

    const input = screen.getByDisplayValue("Test Project");
    fireEvent.keyDown(input, { key: "Escape" });

    expect(onUpdate).not.toHaveBeenCalled();
    // Should show the name as text again
    await waitFor(() => {
      expect(screen.getByText("Test Project")).toBeInTheDocument();
    });
  });

  it("Escape cancels rename, closes the input, and never calls onUpdate", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    fireEvent.contextMenu(screen.getByText("Test Project"));
    fireEvent.click(await screen.findByText("Rename"));

    const input = await screen.findByDisplayValue("Test Project");
    fireEvent.change(input, { target: { value: "Changed Name" } });
    fireEvent.keyDown(input, { key: "Escape" });

    expect(onUpdate).not.toHaveBeenCalled();
    // Input should be gone, original name displayed
    await waitFor(() => {
      expect(screen.queryByDisplayValue("Changed Name")).not.toBeInTheDocument();
      expect(screen.getByText("Test Project")).toBeInTheDocument();
    });
  });

  it("rename can be confirmed with ✓ button after typing", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    fireEvent.contextMenu(screen.getByText("Test Project"));
    fireEvent.click(await screen.findByText("Rename"));

    const input = await screen.findByDisplayValue("Test Project");
    fireEvent.change(input, { target: { value: "New Name" } });

    const confirmBtn = screen.getByLabelText("Confirm rename");
    fireEvent.click(confirmBtn);

    expect(onUpdate).toHaveBeenCalledWith("p1", { name: "New Name" });
  });

  it("rename can be cancelled with ✕ button without premature close", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    fireEvent.contextMenu(screen.getByText("Test Project"));
    fireEvent.click(await screen.findByText("Rename"));

    const input = await screen.findByDisplayValue("Test Project");
    fireEvent.change(input, { target: { value: "Discarded" } });

    // Input should still be visible before clicking cancel
    expect(screen.getByDisplayValue("Discarded")).toBeInTheDocument();

    const cancelBtn = screen.getByLabelText("Cancel rename");
    fireEvent.click(cancelBtn);

    expect(onUpdate).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.queryByDisplayValue("Discarded")).not.toBeInTheDocument();
      expect(screen.getByText("Test Project")).toBeInTheDocument();
    });
  });

  it("Enter validates rename, calls onUpdate, and closes the input cleanly", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    fireEvent.contextMenu(screen.getByText("Test Project"));
    fireEvent.click(await screen.findByText("Rename"));

    const input = await screen.findByDisplayValue("Test Project");
    fireEvent.change(input, { target: { value: "Updated Name" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith("p1", { name: "Updated Name" });

    await waitFor(() => {
      expect(screen.queryByDisplayValue("Updated Name")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Rename project or folder")).not.toBeInTheDocument();
    });
  });

  it("Escape cancels rename without calling onUpdate and restores original text", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    fireEvent.contextMenu(screen.getByText("Test Project"));
    fireEvent.click(await screen.findByText("Rename"));

    const input = await screen.findByDisplayValue("Test Project");
    fireEvent.change(input, { target: { value: "Will Be Discarded" } });
    fireEvent.keyDown(input, { key: "Escape" });

    expect(onUpdate).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.queryByLabelText("Rename project or folder")).not.toBeInTheDocument();
      expect(screen.getByText("Test Project")).toBeInTheDocument();
    });
  });

  it("does not submit during IME composition when Enter is pressed", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    fireEvent.contextMenu(screen.getByText("Test Project"));
    fireEvent.click(await screen.findByText("Rename"));

    const input = await screen.findByDisplayValue("Test Project");
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "日本語" } });
    fireEvent.keyDown(input, { key: "Enter" });

    // Should NOT submit while composing
    expect(onUpdate).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("日本語")).toBeInTheDocument();

    // End composition, then Enter should work
    fireEvent.compositionEnd(input);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onUpdate).toHaveBeenCalledWith("p1", { name: "日本語" });
  });

  it("Tab key commits rename and closes the input", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    fireEvent.contextMenu(screen.getByText("Test Project"));
    fireEvent.click(await screen.findByText("Rename"));

    const input = await screen.findByDisplayValue("Test Project");
    fireEvent.change(input, { target: { value: "Tab Renamed" } });
    fireEvent.keyDown(input, { key: "Tab" });

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith("p1", { name: "Tab Renamed" });

    await waitFor(() => {
      expect(screen.queryByDisplayValue("Tab Renamed")).not.toBeInTheDocument();
    });
  });

  it("Tab key with unchanged name closes input without calling onUpdate", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    fireEvent.contextMenu(screen.getByText("Test Project"));
    fireEvent.click(await screen.findByText("Rename"));

    const input = await screen.findByDisplayValue("Test Project");
    fireEvent.keyDown(input, { key: "Tab" });

    expect(onUpdate).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.queryByLabelText("Rename project or folder")).not.toBeInTheDocument();
    });
  });

  it("rename shows undo toast and onUpdate is called only once", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    fireEvent.contextMenu(screen.getByText("Test Project"));
    fireEvent.click(await screen.findByText("Rename"));

    const input = await screen.findByDisplayValue("Test Project");
    fireEvent.change(input, { target: { value: "Undo Test" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith("p1", { name: "Undo Test" });
    expect(toast).toHaveBeenCalledWith(
      expect.stringContaining("Undo Test"),
      expect.objectContaining({
        action: expect.objectContaining({ label: "Undo" }),
      })
    );
  });

  it("undo action in toast reverts the rename by calling onUpdate with original name", async () => {
    const onUpdate = vi.fn();
    renderTree({ onUpdate });

    fireEvent.contextMenu(screen.getByText("Test Project"));
    fireEvent.click(await screen.findByText("Rename"));

    const input = await screen.findByDisplayValue("Test Project");
    fireEvent.change(input, { target: { value: "Will Undo" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onUpdate).toHaveBeenCalledTimes(1);

    // Simulate clicking the undo action from the toast (use last call to avoid cross-test bleed)
    const toastMock = toast as unknown as ReturnType<typeof vi.fn>;
    const toastCall = toastMock.mock.calls[toastMock.mock.calls.length - 1];
    const undoAction = toastCall[1].action;
    undoAction.onClick();

    expect(onUpdate).toHaveBeenCalledTimes(2);
    expect(onUpdate).toHaveBeenLastCalledWith("p1", { name: "Test Project" });
  });
});
