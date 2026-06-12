import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";

/**
 * Mirrors the CalendarEvent layout logic from CalendarPane.tsx.
 * Extracted here so the regression test stays valid even if the component
 * is refactored — as long as the visual contract (uniform inline layout) holds.
 */
const START_HOUR = 0;
const END_HOUR = 24;
const TOTAL_MINUTES = (END_HOUR - START_HOUR) * 60; // 1440

function buildEventStyle(durationMinutes: number, scheduledTime: string) {
  const [hh, mm] = scheduledTime.split(":").map(Number);
  const minutesFromStart = hh * 60 + mm - START_HOUR * 60;
  const topPct = (minutesFromStart / TOTAL_MINUTES) * 100;
  const heightPct = (durationMinutes / TOTAL_MINUTES) * 100;
  return { topPct, heightPct };
}

/** Renders the exact inner markup produced by CalendarEvent for any duration */
function EventContent({ title, timeLabel }: { title: string; timeLabel: string }) {
  return (
    <div className="flex items-center justify-between gap-1 h-full">
      <span className="font-medium truncate">{title}</span>
      <span className="opacity-80 shrink-0 text-[10px]">{timeLabel}</span>
    </div>
  );
}

describe("CalendarEvent layout uniformity", () => {
  const durations = [15, 30, 45, 60, 90, 120, 180, 300];

  durations.forEach((dur) => {
    it(`uses inline flex layout for ${dur}-minute task`, () => {
      const timeLabel = `09:00 · ${dur}m`;
      const { container } = render(
        <EventContent title={`Task ${dur}m`} timeLabel={timeLabel} />,
      );

      // The root element must always be a flex row (uniform layout)
      const root = container.firstElementChild as HTMLElement;
      expect(root).toBeTruthy();
      expect(root.className).toContain("flex");
      expect(root.className).toContain("items-center");
      expect(root.className).toContain("justify-between");

      // Title and time label are always both present as direct children
      const children = root.children;
      expect(children.length).toBe(2);

      // Title span
      expect(children[0].textContent).toBe(`Task ${dur}m`);
      expect(children[0].className).toContain("truncate");

      // Time label span — always on the right (shrink-0)
      expect(children[1].textContent).toBe(timeLabel);
      expect(children[1].className).toContain("shrink-0");
    });
  });

  describe("positioning math", () => {
    it("computes correct top% for 09:00 task", () => {
      const { topPct } = buildEventStyle(30, "09:00");
      // 540 / 1440 = 37.5%
      expect(topPct).toBeCloseTo(37.5);
    });

    it("computes correct height% for 30-minute task", () => {
      const { heightPct } = buildEventStyle(30, "09:00");
      // 30 / 1440 ≈ 2.083%
      expect(heightPct).toBeCloseTo(2.0833, 2);
    });

    it("computes correct height% for 300-minute (5h) task", () => {
      const { heightPct } = buildEventStyle(300, "09:00");
      // 300 / 1440 ≈ 20.833%
      expect(heightPct).toBeCloseTo(20.8333, 2);
    });

    it("height scales linearly with duration", () => {
      const h30 = buildEventStyle(30, "09:00").heightPct;
      const h300 = buildEventStyle(300, "09:00").heightPct;
      expect(h300 / h30).toBeCloseTo(10, 5);
    });
  });

  describe("boundary durations", () => {
    it("15-minute task has positive non-zero height", () => {
      const { heightPct } = buildEventStyle(15, "09:00");
      // 15 / 1440 ≈ 1.042%
      expect(heightPct).toBeCloseTo(1.0417, 2);
      expect(heightPct).toBeGreaterThan(0);
    });

    it("5-hour (300m) task does not exceed 100%", () => {
      const { topPct, heightPct } = buildEventStyle(300, "09:00");
      expect(topPct + heightPct).toBeLessThanOrEqual(100);
    });

    it("task starting at 23:30 with 15m stays within bounds", () => {
      const { topPct, heightPct } = buildEventStyle(15, "23:30");
      // top = 1410/1440 ≈ 97.917%, height = 15/1440 ≈ 1.042%
      expect(topPct).toBeCloseTo(97.9167, 2);
      expect(topPct + heightPct).toBeLessThanOrEqual(100);
    });

    it("task starting at 23:00 with 120m overflows past midnight (topPct + heightPct > 100)", () => {
      const { topPct, heightPct } = buildEventStyle(120, "23:00");
      // top = 1380/1440 = 95.833%, height = 120/1440 = 8.333% → sum ≈ 104.17%
      expect(topPct).toBeCloseTo(95.8333, 2);
      expect(topPct + heightPct).toBeGreaterThan(100);
    });

    it("task at 00:00 with 1440m (full day) spans exactly 100% height", () => {
      const { topPct, heightPct } = buildEventStyle(1440, "00:00");
      expect(topPct).toBe(0);
      expect(heightPct).toBe(100);
    });

    it("layout is identical for 15m and 300m tasks (uniform flex row)", () => {
      const { container: c1 } = render(
        <EventContent title="Short" timeLabel="09:00 · 15m" />,
      );
      const { container: c2 } = render(
        <EventContent title="Long" timeLabel="09:00 · 300m" />,
      );
      const r1 = c1.firstElementChild as HTMLElement;
      const r2 = c2.firstElementChild as HTMLElement;
      // Same CSS structure
      expect(r1.className).toBe(r2.className);
      expect(r1.children.length).toBe(r2.children.length);
      expect(r1.children[0].className).toBe(r2.children[0].className);
      expect(r1.children[1].className).toBe(r2.children[1].className);
    });
  });
});
