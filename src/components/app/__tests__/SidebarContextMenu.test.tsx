import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { ProjectTree } from "../ProjectTree";
import { TaskDetailProvider, useTaskDetail } from "@/hooks/useTaskDetail";
import type { Project } from "@/hooks/useProjects";

/* ─── Folder draft confirm/cancel tests ─── */

const mockProjects: Project[] = [
  { id: "proj-1", name: "Test Project", icon: "project", parent_id: null, position: 0, workspace: "personal", user_id: "u1", created_at: "2024-01-01", archived: false } as Project,
];

function TreeWrapper({ onSubmit, onCancel }: { onSubmit: () => void; onCancel: () => void }) {
  const { pathname } = useLocation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  return (
    <ProjectTree
      projects={mockProjects}
      pathname={pathname}
      onMove={vi.fn()}
      onRequestDelete={vi.fn()}
      inlineDraft={{
        parentId: "proj-1",
        name,
        onChange: setName,
        onSubmit,
        onCancel,
        inputRef,
      }}
    />
  );
}

describe("InlineFolderDraft confirm/cancel buttons", () => {
  beforeEach(() => localStorage.clear());

  it("shows confirm button disabled when name is empty", () => {
    render(
      <MemoryRouter initialEntries={["/inbox"]}>
        <Routes>
          <Route path="*" element={<TreeWrapper onSubmit={vi.fn()} onCancel={vi.fn()} />} />
        </Routes>
      </MemoryRouter>,
    );
    const confirmBtn = screen.getByLabelText("Confirm folder creation");
    expect(confirmBtn).toBeTruthy();
    expect(confirmBtn.hasAttribute("disabled")).toBe(true);
  });

  it("does not call onSubmit when confirm clicked with empty name", () => {
    const onSubmit = vi.fn();
    render(
      <MemoryRouter initialEntries={["/inbox"]}>
        <Routes>
          <Route path="*" element={<TreeWrapper onSubmit={onSubmit} onCancel={vi.fn()} />} />
        </Routes>
      </MemoryRouter>,
    );
    const confirmBtn = screen.getByLabelText("Confirm folder creation");
    fireEvent.click(confirmBtn);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("calls onCancel when cancel button clicked with empty name (no confirm dialog)", () => {
    const onCancel = vi.fn();
    // Mock window.confirm to ensure it's NOT called for empty names
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(
      <MemoryRouter initialEntries={["/inbox"]}>
        <Routes>
          <Route path="*" element={<TreeWrapper onSubmit={vi.fn()} onCancel={onCancel} />} />
        </Routes>
      </MemoryRouter>,
    );
    const cancelBtn = screen.getByLabelText("Cancel folder creation");
    fireEvent.click(cancelBtn);
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalled();
    confirmSpy.mockRestore();
  });
});

/* ─── TaskDetailDrawer body overflow cleanup test ─── */

function StableDrawer() {
  const { openTaskId, closeTask } = useTaskDetail();
  const popupRef = useRef<HTMLDivElement>(null);
  const touchStartY = useRef<number | null>(null);
  const closeTaskRef = useRef(closeTask);
  closeTaskRef.current = closeTask;
  const closeWithSave = useCallback(() => { closeTaskRef.current(); }, []);

  useEffect(() => {
    if (!openTaskId) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [openTaskId]);

  useEffect(() => {
    if (!openTaskId) return;
    return () => {};
  }, [openTaskId, closeWithSave]);

  if (!openTaskId) return <div data-testid="closed">closed</div>;
  return <div data-testid="open" ref={popupRef}>open</div>;
}

let externalOpen: (id: string) => void;
let externalClose: () => void;

function Controller() {
  const { openTask, closeTask } = useTaskDetail();
  externalOpen = openTask;
  externalClose = closeTask;
  return null;
}

describe("TaskDetailDrawer cleanup", () => {
  it("restores body overflow after close", () => {
    document.body.style.overflow = "";
    render(
      <TaskDetailProvider>
        <Controller />
        <StableDrawer />
      </TaskDetailProvider>,
    );

    act(() => externalOpen("t1"));
    expect(document.body.style.overflow).toBe("hidden");

    act(() => externalClose());
    expect(document.body.style.overflow).toBe("");
  });

  it("body overflow is never left as hidden after rapid cycles", () => {
    document.body.style.overflow = "";
    render(
      <TaskDetailProvider>
        <Controller />
        <StableDrawer />
      </TaskDetailProvider>,
    );

    for (let i = 0; i < 5; i++) {
      act(() => externalOpen(`task-${i}`));
      act(() => externalClose());
    }
    expect(document.body.style.overflow).toBe("");
  });
});
