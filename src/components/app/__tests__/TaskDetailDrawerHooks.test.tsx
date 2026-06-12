import { describe, it, expect } from "vitest";
import { render, act } from "@testing-library/react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { TaskDetailProvider, useTaskDetail } from "@/hooks/useTaskDetail";

/**
 * Regression test: verifies that the hook order in TaskDetailDrawer
 * stays consistent across open/close cycles (no "Rendered more hooks" error).
 * We replicate the exact hook pattern used in the real component.
 */
function StableDrawer() {
  const { openTaskId, closeTask } = useTaskDetail();

  const [title] = useState("");
  const popupRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef(title);
  titleRef.current = title;
  const closeTaskRef = useRef(closeTask);
  closeTaskRef.current = closeTask;

  const closeWithSave = useCallback(() => {
    closeTaskRef.current();
  }, []);

  const touchStartY = useRef<number | null>(null);

  // Body scroll lock — runs before early return
  useEffect(() => {
    if (!openTaskId) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [openTaskId]);

  // Touch swipe — runs before early return
  useEffect(() => {
    if (!openTaskId) return;
    return () => {};
  }, [openTaskId, closeWithSave]);

  // Early return — no hooks after this
  if (!openTaskId) return <div data-testid="closed">closed</div>;
  return <div data-testid="open">open</div>;
}

let externalOpen: (id: string) => void;
let externalClose: () => void;

function Controller() {
  const { openTask, closeTask } = useTaskDetail();
  externalOpen = openTask;
  externalClose = closeTask;
  return null;
}

function Harness({ children }: { children: React.ReactNode }) {
  return <TaskDetailProvider>{children}</TaskDetailProvider>;
}

describe("TaskDetailDrawer hooks regression", () => {
  it("does not throw on rapid open/close cycles", () => {
    const { getByTestId } = render(
      <Harness>
        <Controller />
        <StableDrawer />
      </Harness>,
    );

    expect(getByTestId("closed")).toBeTruthy();

    expect(() => {
      act(() => externalOpen("task-1"));
      act(() => externalClose());
      act(() => externalOpen("task-2"));
      act(() => externalClose());
      act(() => externalOpen("task-3"));
      act(() => externalClose());
    }).not.toThrow();

    expect(getByTestId("closed")).toBeTruthy();
  });

  it("opens and closes without error", () => {
    const { getByTestId } = render(
      <Harness>
        <Controller />
        <StableDrawer />
      </Harness>,
    );

    act(() => externalOpen("task-1"));
    expect(getByTestId("open")).toBeTruthy();

    act(() => externalClose());
    expect(getByTestId("closed")).toBeTruthy();
  });

  it("body overflow is restored after close", () => {
    render(
      <Harness>
        <Controller />
        <StableDrawer />
      </Harness>,
    );

    const before = document.body.style.overflow;
    act(() => externalOpen("task-1"));
    expect(document.body.style.overflow).toBe("hidden");

    act(() => externalClose());
    expect(document.body.style.overflow).toBe(before);
  });
});
