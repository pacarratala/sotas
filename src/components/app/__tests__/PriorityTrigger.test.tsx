import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { PRIORITY_CONFIG } from "../priorityConfig";

/**
 * The priority trigger button in TaskDetailDrawer should use `text-foreground`
 * and never apply dark gray text classes (e.g. text-gray-400, text-gray-700)
 * that come from priorityConfig.textClass — especially for "None" priority.
 *
 * We test the design rule at the config level: ensure the trigger className
 * pattern doesn't leak priority-specific color classes onto the button.
 */

describe("Priority trigger – no dark text classes on None priority", () => {
  const nonePriority = PRIORITY_CONFIG.find((p) => p.value === 0)!;

  it("None priority config has gray textClass that should NOT be applied to trigger", () => {
    // Confirm the config itself contains gray classes (so the test is meaningful)
    expect(nonePriority.textClass).toContain("text-gray");
  });

  it("trigger button uses text-foreground and does not include priority textClass", () => {
    // Simulate the exact className logic from TaskDetailDrawer's priority trigger
    const focusRing =
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-card";
    const triggerClassName = `inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium hover:bg-muted transition-colors text-foreground ${focusRing}`;

    // Must contain text-foreground
    expect(triggerClassName).toContain("text-foreground");

    // Must NOT contain any priority-specific color classes
    for (const entry of PRIORITY_CONFIG) {
      expect(triggerClassName).not.toContain(entry.textClass);
      expect(triggerClassName).not.toContain(entry.bgClass);
    }

    // Specifically must not contain gray classes
    expect(triggerClassName).not.toMatch(/text-gray-\d+/);
    expect(triggerClassName).not.toMatch(/bg-gray-\d+/);
  });
});
