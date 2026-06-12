import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AddTaskInput } from "../AddTaskInput";

// Required transition classes that must stay in sync
const EXPECTED_TRANSITION_CLASSES = [
  "transition-[opacity,transform]",
  "duration-200",
  "ease-out",
  "will-change-[opacity,transform]",
];

const EXPECTED_ICON_HIDDEN_CLASSES = ["opacity-0", "translate-x-2"];
const EXPECTED_ICON_VISIBLE_CLASSES = ["opacity-100", "translate-x-0"];
const EXPECTED_BADGE_HOVER_CLASSES = [
  "group-hover/addtask:opacity-0",
  "group-hover/addtask:translate-x-2",
];

// Mock dependencies
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1", email: "test@example.com" } }),
}));
vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({ projects: [], createProject: vi.fn() }),
}));

function getIconsContainer() {
  // The icons wrapper is the div right after the input
  const input = screen.getByPlaceholderText(/add new task|task title/i);
  // Icons container is the next sibling div with flex
  const parent = input.parentElement!;
  const iconsDiv = parent.querySelector(
    "div.flex.items-center.gap-0\\.5"
  ) as HTMLElement;
  return iconsDiv;
}

function getBadge() {
  return screen.queryByText("T"); // first letter of "test@example.com"
}

describe("AddTaskInput transition consistency", () => {
  const noop = vi.fn();

  it("icons container has the standard transition classes when collapsed", () => {
    render(<AddTaskInput onAdd={noop} />);
    const icons = getIconsContainer();
    expect(icons).toBeTruthy();

    for (const cls of EXPECTED_TRANSITION_CLASSES) {
      expect(icons.className).toContain(cls);
    }
    for (const cls of EXPECTED_ICON_HIDDEN_CLASSES) {
      expect(icons.className).toContain(cls);
    }
  });

  it("icons container has visible classes when input is focused", async () => {
    render(<AddTaskInput onAdd={noop} />);
    const input = screen.getByPlaceholderText(/add new task/i);
    await userEvent.click(input);

    const icons = getIconsContainer();
    for (const cls of EXPECTED_TRANSITION_CLASSES) {
      expect(icons.className).toContain(cls);
    }
    for (const cls of EXPECTED_ICON_VISIBLE_CLASSES) {
      expect(icons.className).toContain(cls);
    }
  });

  it("badge has matching transition and hover classes when collapsed", () => {
    render(<AddTaskInput onAdd={noop} />);
    const badge = getBadge();
    expect(badge).toBeTruthy();

    for (const cls of EXPECTED_TRANSITION_CLASSES) {
      expect(badge!.className).toContain(cls);
    }
    for (const cls of EXPECTED_BADGE_HOVER_CLASSES) {
      expect(badge!.className).toContain(cls);
    }
  });

  it("badge disappears when input is focused (expanded)", async () => {
    render(<AddTaskInput onAdd={noop} />);
    const input = screen.getByPlaceholderText(/add new task/i);
    await userEvent.click(input);

    const badge = getBadge();
    // Badge is conditionally rendered only when !expanded
    expect(badge).toBeNull();
  });

  it("all four action buttons are present", () => {
    render(<AddTaskInput onAdd={noop} />);
    expect(screen.getByLabelText("Schedule")).toBeInTheDocument();
    expect(screen.getByLabelText("Duration")).toBeInTheDocument();
    expect(screen.getByLabelText("Project")).toBeInTheDocument();
    expect(screen.getByLabelText("Recurrence")).toBeInTheDocument();
  });
});
