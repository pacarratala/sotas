import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { ProjectTree } from "../ProjectTree";
import type { Project } from "@/hooks/useProjects";

function LocationDisplay() {
  const { pathname } = useLocation();
  return <div data-testid="location">{pathname}</div>;
}

const mockProjects: Project[] = [
  { id: "proj-1", name: "Test Project", icon: "project", parent_id: null, position: 0, workspace: "personal", user_id: "u1", created_at: "2024-01-01" } as Project,
  { id: "folder-1", name: "Folder A", icon: "folder", parent_id: "proj-1", position: 0, workspace: "personal", user_id: "u1", created_at: "2024-01-01" } as Project,
];

function TreeWithLocation() {
  const { pathname } = useLocation();
  return (
    <>
      <ProjectTree
        projects={mockProjects}
        pathname={pathname}
        onMove={vi.fn()}
        onRequestDelete={vi.fn()}
      />
      <LocationDisplay />
    </>
  );
}

function renderTree(initialRoute: string) {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <Routes>
        <Route path="*" element={<TreeWithLocation />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ProjectTree navigation", () => {
  beforeEach(() => localStorage.clear());

  it("stays on project page when clicking the project name while already active", () => {
    renderTree("/project/proj-1");
    const projectText = screen.getByText("Test Project");
    const link = projectText.closest("a");
    expect(link).toBeTruthy();
    fireEvent.click(link!);
    expect(screen.getByTestId("location").textContent).toBe("/project/proj-1");
  });

  it("does NOT navigate to inbox when clicking the active project", () => {
    renderTree("/project/proj-1");
    const link = screen.getByText("Test Project").closest("a")!;
    fireEvent.click(link);
    expect(screen.getByTestId("location").textContent).not.toBe("/inbox");
  });

  it("navigates to project when clicking from a different route", () => {
    renderTree("/inbox");
    const link = screen.getByText("Test Project").closest("a")!;
    fireEvent.click(link);
    expect(screen.getByTestId("location").textContent).toBe("/project/proj-1");
  });

  it("expand/collapse button has aria-expanded", () => {
    renderTree("/project/proj-1");
    const btn = screen.getByLabelText(/Collapse Test Project|Expand Test Project/i);
    expect(btn).toBeTruthy();
    expect(btn.hasAttribute("aria-expanded")).toBe(true);
  });

  it("persists expanded state in localStorage on toggle", () => {
    renderTree("/project/proj-1");
    const btn = screen.getByLabelText(/Collapse Test Project|Expand Test Project/i);
    fireEvent.click(btn);
    const stored = localStorage.getItem("plandot_sidebar_expanded");
    expect(stored).toBeTruthy();
    expect(JSON.parse(stored!)["proj-1"]).toBeDefined();
  });
});
