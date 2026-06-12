/**
 * Natural-language parser for task quick-capture (Command Bar, future inbox
 * inline input). Pure function — no API calls, no side effects.
 *
 * Recognised tokens, applied in this order. Each match is consumed from the
 * remaining title:
 *
 *   1. Due date     today | tonight | tomorrow | tmw | <weekday>
 *                   | "next week" | "next month"
 *                   | "+Nd" / "+Nw"
 *                   | "in N days/weeks"
 *   2. Priority     !1 / !high · !2 / !med · !3 / !low
 *   3. Project      #name  (fuzzy)
 *      Client       @name  (fuzzy, restricted to root projects)
 *
 * Priority numbering mirrors the user-facing convention "!1 = high" while the
 * stored value follows the dot system (3=High, 2=Medium, 1=Low).
 */

export interface ParserProject {
  id: string;
  name: string;
  parent_id: string | null;
}

export interface ParsedField {
  /** Raw substring matched in the original input, for chip removal. */
  raw: string;
}

export interface ParsedDate extends ParsedField {
  /** ISO date — YYYY-MM-DD. */
  date: string;
  /** Short human label, e.g. "Mon 2", "Tomorrow". */
  label: string;
}

export interface ParsedPriority extends ParsedField {
  /** Stored value: 3=High, 2=Medium, 1=Low. */
  value: 1 | 2 | 3;
  label: "High" | "Medium" | "Low";
}

export interface ParsedProject extends ParsedField {
  id: string;
  name: string;
  kind: "project" | "client";
}

export interface ParseResult {
  /** Title with all matched tokens removed and whitespace tidied. */
  title: string;
  date?: ParsedDate;
  priority?: ParsedPriority;
  project?: ParsedProject;
}

// ---------------------------------------------------------------------------
// Date helpers — kept local so the parser stays dependency-free.
// ---------------------------------------------------------------------------

const WEEKDAYS = [
  "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday",
] as const;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}
function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
/** Next occurrence of the given weekday strictly after `from` (0=Sun..6=Sat). */
function nextWeekday(from: Date, targetDow: number): Date {
  const cur = from.getDay();
  let diff = (targetDow - cur + 7) % 7;
  if (diff === 0) diff = 7;
  return addDays(from, diff);
}
/** Short label like "Mon 2". */
function dateLabel(d: Date, today: Date): string {
  const t = startOfDay(today);
  const x = startOfDay(d);
  const diff = Math.round((x.getTime() - t.getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()];
  return `${dow} ${d.getDate()}`;
}

// ---------------------------------------------------------------------------
// Project fuzzy match — simple "startsWith → includes → letter-subsequence".
// ---------------------------------------------------------------------------

function letterSubsequence(needle: string, hay: string): boolean {
  let i = 0;
  for (let j = 0; j < hay.length && i < needle.length; j++) {
    if (hay[j] === needle[i]) i++;
  }
  return i === needle.length;
}

function findProject(
  needleRaw: string,
  projects: ParserProject[],
  scope: "any" | "client",
): ParserProject | undefined {
  const needle = needleRaw.toLowerCase().trim();
  if (!needle) return undefined;
  const pool = scope === "client" ? projects.filter((p) => !p.parent_id) : projects;
  // 1. exact (case-insensitive)
  const exact = pool.find((p) => p.name.toLowerCase() === needle);
  if (exact) return exact;
  // 2. startsWith
  const starts = pool.find((p) => p.name.toLowerCase().startsWith(needle));
  if (starts) return starts;
  // 3. includes
  const inc = pool.find((p) => p.name.toLowerCase().includes(needle));
  if (inc) return inc;
  // 4. letter subsequence
  return pool.find((p) => letterSubsequence(needle, p.name.toLowerCase()));
}

// ---------------------------------------------------------------------------
// Tokenisers — each returns the matched piece (raw substring + value) or null.
// They operate on the current working title and never mutate it directly.
// ---------------------------------------------------------------------------

interface DateMatch {
  raw: string;
  date: Date;
}

function matchDate(input: string, today: Date): DateMatch | null {
  // Order matters — longer / more specific patterns first.
  const patterns: Array<{ re: RegExp; build: (m: RegExpMatchArray) => Date | null }> = [
    { re: /\bnext\s+week\b/i, build: () => nextWeekday(today, 1) },
    { re: /\bnext\s+month\b/i, build: () => {
      const d = new Date(today);
      d.setMonth(d.getMonth() + 1, 1);
      return d;
    } },
    { re: /\bin\s+(\d+)\s+days?\b/i, build: (m) => addDays(today, parseInt(m[1], 10)) },
    { re: /\bin\s+(\d+)\s+weeks?\b/i, build: (m) => addDays(today, parseInt(m[1], 10) * 7) },
    { re: /(^|\s)\+(\d+)d\b/i, build: (m) => addDays(today, parseInt(m[2], 10)) },
    { re: /(^|\s)\+(\d+)w\b/i, build: (m) => addDays(today, parseInt(m[2], 10) * 7) },
    { re: /\b(today|tonight)\b/i, build: () => today },
    { re: /\b(tomorrow|tmw)\b/i, build: () => addDays(today, 1) },
    { re: /\b(sun|mon|tue|wed|thu|fri|sat)(?:day|nesday|rsday|urday|sday|day)?\b/i, build: (m) => {
      const short = m[1].toLowerCase();
      const dow = WEEKDAYS.findIndex((w) => w.startsWith(short));
      return dow >= 0 ? nextWeekday(today, dow) : null;
    } },
  ];

  for (const { re, build } of patterns) {
    const m = input.match(re);
    if (!m) continue;
    const date = build(m);
    if (!date) continue;
    // Trim a leading whitespace captured by the +Nd/+Nw patterns so the
    // returned `raw` matches what we'll strip from the input.
    const raw = m[0].replace(/^\s+/, "");
    return { raw, date };
  }
  return null;
}

interface PriorityMatch {
  raw: string;
  value: 1 | 2 | 3;
  label: "High" | "Medium" | "Low";
}

function matchPriority(input: string): PriorityMatch | null {
  const re = /!(1|2|3|high|med(?:ium)?|low)\b/i;
  const m = input.match(re);
  if (!m) return null;
  const token = m[1].toLowerCase();
  let value: 1 | 2 | 3;
  if (token === "1" || token === "high") value = 3;
  else if (token === "2" || token === "med" || token === "medium") value = 2;
  else value = 1;
  const label = value === 3 ? "High" : value === 2 ? "Medium" : "Low";
  return { raw: m[0], value, label };
}

interface ProjectMatch {
  raw: string;
  id: string;
  name: string;
  kind: "project" | "client";
}

function matchProject(
  input: string,
  projects: ParserProject[],
): ProjectMatch | null {
  // `#name` — any project; `@name` — root project (client). Allow letters,
  // digits, dashes and underscores in the token.
  const re = /([#@])([A-Za-z0-9_\-]+)/;
  const m = input.match(re);
  if (!m) return null;
  const [raw, sigil, name] = m;
  const found = findProject(name, projects, sigil === "@" ? "client" : "any");
  if (!found) return null;
  return {
    raw,
    id: found.id,
    name: found.name,
    kind: sigil === "@" ? "client" : "project",
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

function removeFirst(haystack: string, needle: string): string {
  const idx = haystack.toLowerCase().indexOf(needle.toLowerCase());
  if (idx < 0) return haystack;
  return haystack.slice(0, idx) + haystack.slice(idx + needle.length);
}

function tidy(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

export function parseNaturalInput(
  input: string,
  projects: ParserProject[] = [],
  now: Date = new Date(),
): ParseResult {
  const today = startOfDay(now);
  let working = input;

  // 1. Date (first match wins; ignore subsequent ones implicitly).
  const dateHit = matchDate(working, today);
  let date: ParsedDate | undefined;
  if (dateHit) {
    working = removeFirst(working, dateHit.raw);
    date = {
      raw: dateHit.raw,
      date: toISODate(dateHit.date),
      label: dateLabel(dateHit.date, today),
    };
  }

  // 2. Priority.
  const prioHit = matchPriority(working);
  let priority: ParsedPriority | undefined;
  if (prioHit) {
    working = removeFirst(working, prioHit.raw);
    priority = { raw: prioHit.raw, value: prioHit.value, label: prioHit.label };
  }

  // 3. Project / client.
  const projHit = matchProject(working, projects);
  let project: ParsedProject | undefined;
  if (projHit) {
    working = removeFirst(working, projHit.raw);
    project = { raw: projHit.raw, id: projHit.id, name: projHit.name, kind: projHit.kind };
  }

  return { title: tidy(working), date, priority, project };
}
