import { addDays, nextMonday, format, parse, isValid, startOfWeek, addWeeks, startOfMonth, addMonths } from "date-fns";

export interface ParsedTask {
  title: string;
  date: Date | null;
  time: string | null;
  priority: number | null; // 1-4
  duration: number | null; // minutes
}

const WEEKDAYS: Record<string, number> = {
  monday: 1, tuesday: 2, wednesday: 3, thursday: 4,
  friday: 5, saturday: 6, sunday: 0,
  mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 0,
  lundi: 1, mardi: 2, mercredi: 3, jeudi: 4,
  vendredi: 5, samedi: 6, dimanche: 0,
};

const RELATIVE_DATES: Record<string, (now: Date) => Date> = {
  today: (n) => n,
  tomorrow: (n) => addDays(n, 1),
  "next week": (n) => nextMonday(n),
  "next month": (n) => startOfMonth(addMonths(n, 1)),
  "cette semaine": (n) => n,
  demain: (n) => addDays(n, 1),
  "semaine prochaine": (n) => nextMonday(n),
  "mois prochain": (n) => startOfMonth(addMonths(n, 1)),
  "aujourd'hui": (n) => n,
  "aujourdhui": (n) => n,
};

/**
 * Parse a natural-language task string into structured data.
 * Examples:
 *   "Call client friday 14h P2"       → title="Call client", date=next friday, time=14:00, priority=2
 *   "Buy groceries tomorrow 30min"    → title="Buy groceries", date=tomorrow, duration=30
 *   "Review PR next week P1 1h"       → title="Review PR", date=next monday, priority=1, duration=60
 */
export function parseNaturalTask(input: string): ParsedTask {
  let text = input.trim();
  const now = new Date();

  let priority: number | null = null;
  let date: Date | null = null;
  let time: string | null = null;
  let duration: number | null = null;

  // Extract priority: P1, P2, P3, P4 (case insensitive)
  text = text.replace(/\b[Pp]([1-4])\b/g, (_, p) => {
    priority = parseInt(p);
    return "";
  });

  // Extract duration: "30min", "1h", "1h30", "2h", "45m", "90 minutes"
  text = text.replace(/\b(\d+)\s*h\s*(\d+)?\s*(?:min(?:utes?)?)?\b/gi, (_, h, m) => {
    duration = parseInt(h) * 60 + (m ? parseInt(m) : 0);
    return "";
  });
  if (!duration) {
    text = text.replace(/\b(\d+)\s*(?:min(?:utes?)?|m)\b/gi, (_, m) => {
      duration = parseInt(m);
      return "";
    });
  }

  // Extract time: "14h30", "14h", "14:30", "2pm", "2:30pm"
  text = text.replace(/\b(\d{1,2})\s*[h:]\s*(\d{2})\b/g, (_, h, m) => {
    const hh = parseInt(h);
    const mm = parseInt(m);
    if (hh >= 0 && hh < 24 && mm >= 0 && mm < 60) {
      time = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    }
    return "";
  });
  if (!time) {
    text = text.replace(/\b(\d{1,2})\s*h\b/gi, (_, h) => {
      const hh = parseInt(h);
      if (hh >= 0 && hh < 24) {
        time = `${String(hh).padStart(2, "0")}:00`;
      }
      return "";
    });
  }
  if (!time) {
    text = text.replace(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/gi, (_, h, m, ap) => {
      let hh = parseInt(h);
      const mm = m ? parseInt(m) : 0;
      if (ap.toLowerCase() === "pm" && hh < 12) hh += 12;
      if (ap.toLowerCase() === "am" && hh === 12) hh = 0;
      if (hh >= 0 && hh < 24 && mm >= 0 && mm < 60) {
        time = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
      }
      return "";
    });
  }

  // Extract relative dates (multi-word first)
  const lowerText = text.toLowerCase();
  for (const [keyword, fn] of Object.entries(RELATIVE_DATES).sort((a, b) => b[0].length - a[0].length)) {
    const idx = lowerText.indexOf(keyword);
    if (idx !== -1) {
      date = fn(now);
      text = text.slice(0, idx) + text.slice(idx + keyword.length);
      break;
    }
  }

  // Extract weekday names
  if (!date) {
    for (const [name, dayNum] of Object.entries(WEEKDAYS)) {
      const regex = new RegExp(`\\b${name}\\b`, "i");
      if (regex.test(text)) {
        const today = now.getDay();
        let diff = dayNum - today;
        if (diff <= 0) diff += 7;
        date = addDays(now, diff);
        text = text.replace(regex, "");
        break;
      }
    }
  }

  // Extract date patterns: "1/5", "01/05", "1 may", "may 1"
  if (!date) {
    const dateFormats = ["d/M", "dd/MM", "d MMMM", "MMMM d", "dd-MM", "yyyy-MM-dd"];
    for (const fmt of dateFormats) {
      const match = text.match(/\b(\d{1,4}[\s/\-]\w+|\w+[\s/\-]\d{1,4})\b/);
      if (match) {
        const parsed = parse(match[0], fmt, now);
        if (isValid(parsed)) {
          date = parsed;
          text = text.replace(match[0], "");
          break;
        }
      }
    }
  }

  // Clean up title
  const title = text.replace(/\s{2,}/g, " ").trim();

  return { title, date, time, priority, duration };
}
