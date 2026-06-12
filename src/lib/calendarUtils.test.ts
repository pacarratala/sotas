import { describe, it, expect } from "vitest";
import {
  isHourLabelTooClose,
  buildHiddenHours,
  OVERLAP_MARGIN_MINUTES,
  fmtTime,
  buildTimeLabel,
} from "@/lib/calendarUtils";

describe("OVERLAP_MARGIN_MINUTES", () => {
  it("must be at least 20 minutes", () => {
    expect(OVERLAP_MARGIN_MINUTES).toBeGreaterThanOrEqual(20);
  });
});

describe("isHourLabelTooClose", () => {
  it("returns false when showNow is false regardless of proximity", () => {
    expect(isHourLabelTooClose(false, 600, 10)).toBe(false);
  });

  it("returns true when now is exactly on the hour", () => {
    expect(isHourLabelTooClose(true, 600, 10)).toBe(true);
  });

  it("returns true when now is 19 minutes before the hour (within margin)", () => {
    expect(isHourLabelTooClose(true, 581, 10)).toBe(true);
  });

  it("returns true when now is 19 minutes after the hour (within margin)", () => {
    expect(isHourLabelTooClose(true, 619, 10)).toBe(true);
  });

  it("returns false when now is exactly 20 minutes away (boundary)", () => {
    expect(isHourLabelTooClose(true, 580, 10)).toBe(false);
  });

  it("returns false when now is exactly 20 minutes after (boundary)", () => {
    expect(isHourLabelTooClose(true, 620, 10)).toBe(false);
  });

  it("returns false when now is far from the hour", () => {
    expect(isHourLabelTooClose(true, 630, 8)).toBe(false);
  });

  it("handles midnight edge case (hour 0)", () => {
    expect(isHourLabelTooClose(true, 10, 0)).toBe(true);
  });

  it("handles late evening (hour 23)", () => {
    expect(isHourLabelTooClose(true, 1385, 23)).toBe(true);
  });

  it("never hides a label more than 20 minutes away for any hour", () => {
    for (let h = 0; h <= 23; h++) {
      expect(isHourLabelTooClose(true, h * 60 + 20, h)).toBe(false);
      expect(isHourLabelTooClose(true, h * 60 - 20, h)).toBe(false);
    }
  });
});

describe("buildHiddenHours", () => {
  const hours = Array.from({ length: 24 }, (_, i) => i);

  it("returns empty set when showNow is false", () => {
    const result = buildHiddenHours(false, 600, hours);
    expect(result.size).toBe(0);
  });

  it("hides only the nearby hour when now is on the hour", () => {
    const result = buildHiddenHours(true, 600, hours); // 10:00
    expect(result.has(10)).toBe(true);
    expect(result.has(9)).toBe(false);
    expect(result.has(11)).toBe(false);
  });

  it("hides the nearby hour when within margin", () => {
    const result = buildHiddenHours(true, 595, hours); // 9:55 → close to 10:00
    expect(result.has(10)).toBe(true);
    expect(result.has(9)).toBe(false);
  });

  it("does not hide any hour at exactly ±20 boundary", () => {
    const result = buildHiddenHours(true, 580, hours); // 9:40, exactly 20 from 10:00
    expect(result.has(10)).toBe(false);
  });

  it("returns a stable set for the same inputs", () => {
    const a = buildHiddenHours(true, 600, hours);
    const b = buildHiddenHours(true, 600, hours);
    expect([...a]).toEqual([...b]);
  });

  it("only processes provided hours subset", () => {
    const subset = [8, 9, 10, 11];
    const result = buildHiddenHours(true, 600, subset);
    expect(result.has(10)).toBe(true);
    expect(result.size).toBe(1);
  });
});

describe("fmtTime", () => {
  it("formats regular minutes correctly", () => {
    expect(fmtTime(0)).toBe("00:00");
    expect(fmtTime(60)).toBe("01:00");
    expect(fmtTime(9 * 60 + 30)).toBe("09:30");
    expect(fmtTime(23 * 60 + 59)).toBe("23:59");
  });

  it("wraps past midnight (≥ 1440)", () => {
    expect(fmtTime(1440)).toBe("00:00");
    expect(fmtTime(1440 + 30)).toBe("00:30");
    expect(fmtTime(1500)).toBe("01:00");
    expect(fmtTime(1440 + 3 * 60 + 15)).toBe("03:15");
  });

  it("handles negative values (wraps backwards from midnight)", () => {
    expect(fmtTime(-60)).toBe("23:00");
    expect(fmtTime(-1)).toBe("23:59");
    expect(fmtTime(-1440)).toBe("00:00");
  });
});

describe("buildTimeLabel", () => {
  it("builds label for a normal event", () => {
    expect(buildTimeLabel(9 * 60, 60)).toBe("09:00–10:00 · 60m");
    expect(buildTimeLabel(14 * 60 + 30, 90)).toBe("14:30–16:00 · 90m");
  });

  it("builds label for an event crossing midnight", () => {
    // 23:00 + 120min → ends at 01:00 next day
    expect(buildTimeLabel(23 * 60, 120)).toBe("23:00–01:00 · 120m");
  });

  it("builds label for an event ending exactly at midnight", () => {
    expect(buildTimeLabel(23 * 60, 60)).toBe("23:00–00:00 · 60m");
  });

  it("handles short 5-minute snap increments", () => {
    expect(buildTimeLabel(23 * 60 + 55, 10)).toBe("23:55–00:05 · 10m");
  });

  it("handles very long event crossing midnight", () => {
    // 22:00 + 240min (4h) → 02:00
    expect(buildTimeLabel(22 * 60, 240)).toBe("22:00–02:00 · 240m");
  });
});
