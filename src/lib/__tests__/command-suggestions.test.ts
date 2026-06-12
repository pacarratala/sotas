import { describe, it, expect } from "vitest";
import { getSuggestions, formatElapsed } from "../command-suggestions";

describe("formatElapsed", () => {
  it("formats sub-minute as seconds", () => {
    expect(formatElapsed(45)).toBe("45s");
  });
  it("formats minutes", () => {
    expect(formatElapsed(125)).toBe("2m");
  });
  it("formats hours + zero-padded minutes", () => {
    expect(formatElapsed(3725)).toBe("1h 02m");
  });
});

describe("getSuggestions", () => {
  it("returns defaults on a neutral route", () => {
    const s = getSuggestions({ currentRoute: "/archives" });
    expect(s.map((x) => x.id)).toEqual(["create-task-inbox", "start-free-session"]);
  });

  it("surfaces cockpit entries when on /clients/:id", () => {
    const s = getSuggestions({
      currentRoute: "/clients/abc",
      currentClientId: "abc",
      currentClientName: "Acme",
    });
    expect(s.map((x) => x.id)).toEqual([
      "create-task-in-client",
      "start-timer-client",
      "add-note-client",
    ]);
    expect(s[0].label).toContain("Acme");
  });

  it("puts the running timer first regardless of view", () => {
    const s = getSuggestions({
      currentRoute: "/clients/abc",
      currentClientId: "abc",
      currentClientName: "Acme",
      runningTimer: { elapsedSeconds: 3725 },
    });
    expect(s[0].id).toBe("stop-timer");
    expect(s[0].label).toContain("1h 02m");
  });

  it("surfaces the next overdue task on /today", () => {
    const s = getSuggestions({
      currentRoute: "/today",
      overdueTasks: [{ id: "t1", title: "Ship report" }],
    });
    expect(s.find((x) => x.id === "open-overdue")).toBeTruthy();
  });

  it("does not show overdue entry on /today when nothing is overdue", () => {
    const s = getSuggestions({ currentRoute: "/today", overdueTasks: [] });
    expect(s.find((x) => x.id === "open-overdue")).toBeFalsy();
  });

  it("surfaces due scheduled templates when count > 0", () => {
    const s = getSuggestions({ currentRoute: "/inbox", dueSchedulesCount: 3 });
    const entry = s.find((x) => x.id === "apply-schedules");
    expect(entry?.label).toBe("Apply 3 scheduled templates now");
  });

  it("caps output at 4 suggestions", () => {
    const s = getSuggestions({
      currentRoute: "/clients/abc",
      currentClientId: "abc",
      currentClientName: "Acme",
      runningTimer: { elapsedSeconds: 60 },
      dueSchedulesCount: 2,
    });
    expect(s.length).toBeLessThanOrEqual(4);
    expect(s[0].id).toBe("stop-timer");
  });

  it("is deterministic for identical context", () => {
    const ctx = { currentRoute: "/today", overdueTasks: [{ id: "t1", title: "A" }] };
    expect(getSuggestions(ctx)).toEqual(getSuggestions(ctx));
  });
});
